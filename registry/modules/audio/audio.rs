// Audio on Windows: Win32 winmm MCI playback and recording. Spec: Audio.native.ts next to this
// file. Copied into the app by `bake add audio` (registry/modules/audio); the app owns it.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::audio_spec::*;
use bake_runtime::modules::{ModuleError, Subscription};

struct State {
    is_loaded: bool,
    is_playing: bool,
    is_looping: bool,
    volume: f64,
    recording_path: Option<String>,
    recording_started: Option<Instant>,
}

pub struct AudioModule {
    state: Arc<Mutex<State>>,
}

impl Default for AudioModule {
    fn default() -> Self {
        Self {
            state: Arc::new(Mutex::new(State {
                is_loaded: false,
                is_playing: false,
                is_looping: false,
                volume: 1.0,
                recording_path: None,
                recording_started: None,
            })),
        }
    }
}

impl AudioModule {
    fn status_snapshot(state: &Arc<Mutex<State>>) -> AudioStatus {
        let s = state.lock().unwrap();
        let pos_ms = if s.is_loaded { winmm::query_u64("status bn_audio position").unwrap_or(0) } else { 0 };
        let len_ms = if s.is_loaded { winmm::query_u64("status bn_audio length").unwrap_or(0) } else { 0 };
        AudioStatus {
            isLoaded: s.is_loaded,
            isPlaying: s.is_playing,
            positionSeconds: pos_ms as f64 / 1000.0,
            durationSeconds: len_ms as f64 / 1000.0,
            volume: s.volume,
            isLooping: s.is_looping,
        }
    }
}

impl AudioSpec for AudioModule {
    fn load(&self, uri: String, options: Option<AudioPlayOptions>) -> Result<AudioStatus, ModuleError> {
        let trimmed = uri.trim();
        if trimmed.is_empty() {
            return Err(ModuleError::new("E_ARGUMENT", "Audio.load: uri must not be empty"));
        }
        if let Some(requested_vol) = options.as_ref().and_then(|o| o.volume) {
            if !requested_vol.is_finite() || !(0.0..=1.0).contains(&requested_vol) {
                return Err(ModuleError::new(
                    "E_ARGUMENT",
                    "Audio.load: volume must be finite and in [0, 1]",
                ));
            }
        }
        let existing_vol = self.state.lock().unwrap().volume;
        let vol = options.as_ref().and_then(|o| o.volume).unwrap_or(existing_vol);
        let looping = options.as_ref().and_then(|o| o.isLooping).unwrap_or(false);

        let _ = winmm::send("close bn_audio");
        let path = trimmed.strip_prefix("file:///").unwrap_or(trimmed).replace('"', "");
        winmm::send(&format!("open \"{path}\" alias bn_audio"))
            .map_err(|e| ModuleError::new("E_FAILED", format!("Audio.load failed: {e}")))?;
        let _ = winmm::send("set bn_audio time format milliseconds");
        let _ = winmm::send(&format!("setaudio bn_audio volume to {}", (vol * 1000.0) as u32));
        {
            let mut s = self.state.lock().unwrap();
            s.is_loaded = true;
            s.is_playing = false;
            s.is_looping = looping;
            s.volume = vol;
        }
        Ok(Self::status_snapshot(&self.state))
    }

    fn unload(&self) -> Result<(), ModuleError> {
        let _ = winmm::send("close bn_audio");
        let mut s = self.state.lock().unwrap();
        s.is_loaded = false;
        s.is_playing = false;
        s.is_looping = false;
        Ok(())
    }

    fn play(&self) -> Result<(), ModuleError> {
        let looping = {
            let s = self.state.lock().unwrap();
            if !s.is_loaded {
                return Err(ModuleError::new("E_FAILED", "Audio.play: no audio source is loaded"));
            }
            s.is_looping
        };
        let cmd = if looping { "play bn_audio repeat" } else { "play bn_audio" };
        winmm::send(cmd).map_err(|e| ModuleError::new("E_FAILED", format!("Audio.play failed: {e}")))?;
        self.state.lock().unwrap().is_playing = true;
        Ok(())
    }

    fn pause(&self) -> Result<(), ModuleError> {
        let _ = winmm::send("pause bn_audio");
        self.state.lock().unwrap().is_playing = false;
        Ok(())
    }

    fn stop(&self) -> Result<(), ModuleError> {
        let _ = winmm::send("stop bn_audio");
        let _ = winmm::send("seek bn_audio to start");
        self.state.lock().unwrap().is_playing = false;
        Ok(())
    }

    fn seek(&self, seconds: f64) -> Result<(), ModuleError> {
        if !seconds.is_finite() || seconds < 0.0 {
            return Err(ModuleError::new("E_ARGUMENT", "Audio.seek: seconds must be finite and >= 0"));
        }
        if !self.state.lock().unwrap().is_loaded {
            return Err(ModuleError::new("E_FAILED", "Audio.seek: no audio source is loaded"));
        }
        let ms = (seconds * 1000.0) as u64;
        winmm::send(&format!("seek bn_audio to {ms}"))
            .map_err(|e| ModuleError::new("E_FAILED", format!("Audio.seek failed: {e}")))?;
        if self.state.lock().unwrap().is_playing {
            let _ = winmm::send("play bn_audio");
        }
        Ok(())
    }

    fn set_volume(&self, volume: f64) -> Result<(), ModuleError> {
        if !volume.is_finite() || !(0.0..=1.0).contains(&volume) {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Audio.setVolume: volume must be finite and in [0, 1]",
            ));
        }
        self.state.lock().unwrap().volume = volume;
        let _ = winmm::send(&format!("setaudio bn_audio volume to {}", (volume * 1000.0) as u32));
        Ok(())
    }

    fn get_status(&self) -> Result<AudioStatus, ModuleError> {
        Ok(Self::status_snapshot(&self.state))
    }

    fn start_recording(&self) -> Result<(), ModuleError> {
        let _ = winmm::send("close bn_rec");
        winmm::send("open new type waveaudio alias bn_rec")
            .map_err(|e| ModuleError::new("E_FAILED", format!("Audio.startRecording failed: {e}")))?;
        winmm::send("record bn_rec")
            .map_err(|e| ModuleError::new("E_FAILED", format!("Audio.startRecording failed: {e}")))?;
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let path = std::env::temp_dir()
            .join(format!("bakenative-recording-{ts}.wav"))
            .to_string_lossy()
            .into_owned();
        let mut s = self.state.lock().unwrap();
        s.recording_path = Some(path);
        s.recording_started = Some(Instant::now());
        Ok(())
    }

    fn stop_recording(&self) -> Result<AudioRecordingResult, ModuleError> {
        let (path, started) = {
            let mut s = self.state.lock().unwrap();
            (s.recording_path.take(), s.recording_started.take())
        };
        let path = path.ok_or_else(|| ModuleError::new("E_FAILED", "Audio.stopRecording: no active recording"))?;
        let duration = started.map(|i| i.elapsed().as_secs_f64()).unwrap_or(0.0);
        let _ = winmm::send("stop bn_rec");
        let _ = winmm::send(&format!("save bn_rec \"{path}\""));
        let _ = winmm::send("close bn_rec");
        Ok(AudioRecordingResult {
            uri: path_to_file_uri(&path),
            durationSeconds: duration,
        })
    }

    fn on_status_update(
        &self,
        emit: Box<dyn Fn(AudioStatus) + Send + Sync>,
    ) -> Result<Subscription, ModuleError> {
        let running = Arc::new(AtomicBool::new(true));
        let flag = running.clone();
        let state = self.state.clone();
        std::thread::spawn(move || {
            while flag.load(Ordering::Relaxed) {
                emit(Self::status_snapshot(&state));
                std::thread::sleep(Duration::from_millis(250));
            }
        });
        Ok(Box::new(move || {
            running.store(false, Ordering::Relaxed);
        }))
    }
}

fn path_to_file_uri(path: &str) -> String {
    let normalized = path.replace('\\', "/");
    let mut encoded = String::with_capacity(normalized.len() + 8);
    encoded.push_str("file:///");
    for ch in normalized.trim_start_matches('/').chars() {
        match ch {
            '%' => encoded.push_str("%25"),
            ' ' => encoded.push_str("%20"),
            '#' => encoded.push_str("%23"),
            '?' => encoded.push_str("%3F"),
            _ => encoded.push(ch),
        }
    }
    encoded
}

mod winmm {
    use std::ffi::c_void;

    #[link(name = "winmm")]
    unsafe extern "system" {
        fn mciSendStringW(cmd: *const u16, ret: *mut u16, ret_len: u32, hwnd: *mut c_void) -> u32;
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn send(cmd: &str) -> Result<String, u32> {
        let wcmd = wide(cmd);
        let mut buf = vec![0u16; 256];
        let rc = unsafe { mciSendStringW(wcmd.as_ptr(), buf.as_mut_ptr(), buf.len() as u32, std::ptr::null_mut()) };
        if rc != 0 {
            return Err(rc);
        }
        let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        Ok(String::from_utf16_lossy(&buf[..len]))
    }

    pub fn query_u64(cmd: &str) -> Option<u64> {
        send(cmd).ok()?.trim().parse::<u64>().ok()
    }
}
