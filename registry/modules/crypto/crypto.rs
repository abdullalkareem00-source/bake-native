// Crypto on Windows: Win32 BCrypt CNG (bcrypt.dll) for SHA-256/384/512/SHA-1/MD5 digests,
// HMAC signatures, and BCryptGenRandom CSPRNG bytes — zero external crates.
// Spec: Crypto.native.ts next to this file. Copied into the app by `bake add crypto`
// (registry/modules/crypto); the app owns it.

use crate::crypto_spec::*;
use bake_runtime::modules::ModuleError;

#[derive(Default)]
pub struct CryptoModule;

impl CryptoSpec for CryptoModule {
    fn digest_string(
        &self,
        algorithm: DigestAlgorithm,
        data: String,
        encoding: Option<DigestEncoding>,
    ) -> Result<String, ModuleError> {
        let bytes = bcrypt::hash(alg_name(&algorithm), None, data.as_bytes())?;
        Ok(encode(&bytes, encoding.unwrap_or(DigestEncoding::Hex)))
    }

    fn hmac(&self, options: HmacOptions) -> Result<String, ModuleError> {
        if options.key.is_empty() {
            return Err(ModuleError::new("E_ARGUMENT", "Crypto.hmac: key must not be empty"));
        }
        let bytes = bcrypt::hash(alg_name(&options.algorithm), Some(options.key.as_bytes()), options.data.as_bytes())?;
        Ok(encode(&bytes, options.encoding.unwrap_or(DigestEncoding::Hex)))
    }

    fn random_bytes(&self, byte_count: i64, encoding: Option<DigestEncoding>) -> Result<String, ModuleError> {
        const MAX_RANDOM_BYTES: i64 = 1_048_576;
        if !(1..=MAX_RANDOM_BYTES).contains(&byte_count) {
            return Err(ModuleError::new(
                "E_ARGUMENT",
                "Crypto.randomBytes: byteCount must be between 1 and 1048576",
            ));
        }
        let bytes = bcrypt::random_bytes(byte_count as usize)?;
        Ok(encode(&bytes, encoding.unwrap_or(DigestEncoding::Hex)))
    }
}

fn alg_name(alg: &DigestAlgorithm) -> &'static str {
    match alg {
        DigestAlgorithm::Sha256 => "SHA256",
        DigestAlgorithm::Sha384 => "SHA384",
        DigestAlgorithm::Sha512 => "SHA512",
        DigestAlgorithm::Sha1 => "SHA1",
        DigestAlgorithm::Md5 => "MD5",
    }
}

fn encode(bytes: &[u8], encoding: DigestEncoding) -> String {
    match encoding {
        DigestEncoding::Hex => {
            const HEX: &[u8; 16] = b"0123456789abcdef";
            let mut out = String::with_capacity(bytes.len() * 2);
            for &b in bytes {
                out.push(HEX[(b >> 4) as usize] as char);
                out.push(HEX[(b & 0x0f) as usize] as char);
            }
            out
        }
        DigestEncoding::Base64 => encode_base64(bytes),
    }
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

mod bcrypt {
    use bake_runtime::modules::ModuleError;
    use std::ffi::c_void;

    const BCRYPT_ALG_HANDLE_HMAC_FLAG: u32 = 0x0000_0008;
    const BCRYPT_USE_SYSTEM_PREFERRED_RNG: u32 = 0x0000_0002;

    #[link(name = "bcrypt")]
    unsafe extern "system" {
        fn BCryptOpenAlgorithmProvider(
            alg: *mut *mut c_void,
            id: *const u16,
            implementation: *const u16,
            flags: u32,
        ) -> i32;
        fn BCryptCloseAlgorithmProvider(alg: *mut c_void, flags: u32) -> i32;
        fn BCryptGetProperty(
            obj: *mut c_void,
            prop: *const u16,
            output: *mut u8,
            output_len: u32,
            result: *mut u32,
            flags: u32,
        ) -> i32;
        fn BCryptCreateHash(
            alg: *mut c_void,
            hash: *mut *mut c_void,
            hash_obj: *mut u8,
            hash_obj_len: u32,
            secret: *const u8,
            secret_len: u32,
            flags: u32,
        ) -> i32;
        fn BCryptHashData(hash: *mut c_void, input: *const u8, input_len: u32, flags: u32) -> i32;
        fn BCryptFinishHash(hash: *mut c_void, output: *mut u8, output_len: u32, flags: u32) -> i32;
        fn BCryptDestroyHash(hash: *mut c_void) -> i32;
        fn BCryptGenRandom(alg: *mut c_void, buf: *mut u8, buf_len: u32, flags: u32) -> i32;
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn check(status: i32, op: &str) -> Result<(), ModuleError> {
        if status >= 0 {
            Ok(())
        } else {
            Err(ModuleError::new("E_FAILED", format!("{op} failed (NTSTATUS 0x{:08x})", status as u32)))
        }
    }

    pub fn hash(algorithm: &str, key: Option<&[u8]>, data: &[u8]) -> Result<Vec<u8>, ModuleError> {
        let alg_w = wide(algorithm);
        let flags = if key.is_some() { BCRYPT_ALG_HANDLE_HMAC_FLAG } else { 0 };
        let mut alg_handle: *mut c_void = std::ptr::null_mut();
        unsafe {
            check(
                BCryptOpenAlgorithmProvider(&mut alg_handle, alg_w.as_ptr(), std::ptr::null(), flags),
                "BCryptOpenAlgorithmProvider",
            )?;
        }

        let res = (|| -> Result<Vec<u8>, ModuleError> {
            let prop_len = wide("HashDigestLength");
            let mut digest_len: u32 = 0;
            let mut cb_data: u32 = 0;
            unsafe {
                check(
                    BCryptGetProperty(
                        alg_handle,
                        prop_len.as_ptr(),
                        (&mut digest_len as *mut u32).cast(),
                        std::mem::size_of::<u32>() as u32,
                        &mut cb_data,
                        0,
                    ),
                    "BCryptGetProperty(HashDigestLength)",
                )?;
            }

            let mut hash_handle: *mut c_void = std::ptr::null_mut();
            let (secret_ptr, secret_len) = match key {
                Some(k) => (k.as_ptr(), k.len() as u32),
                None => (std::ptr::null(), 0),
            };
            unsafe {
                check(
                    BCryptCreateHash(
                        alg_handle,
                        &mut hash_handle,
                        std::ptr::null_mut(),
                        0,
                        secret_ptr,
                        secret_len,
                        0,
                    ),
                    "BCryptCreateHash",
                )?;
            }

            let mut digest = vec![0u8; digest_len as usize];
            let hash_res = unsafe {
                check(
                    BCryptHashData(hash_handle, data.as_ptr(), data.len() as u32, 0),
                    "BCryptHashData",
                )
                .and_then(|()| {
                    check(
                        BCryptFinishHash(hash_handle, digest.as_mut_ptr(), digest_len, 0),
                        "BCryptFinishHash",
                    )
                })
            };
            unsafe {
                BCryptDestroyHash(hash_handle);
            }
            hash_res?;
            Ok(digest)
        })();

        unsafe {
            BCryptCloseAlgorithmProvider(alg_handle, 0);
        }
        res
    }

    pub fn random_bytes(count: usize) -> Result<Vec<u8>, ModuleError> {
        let mut buf = vec![0u8; count];
        unsafe {
            check(
                BCryptGenRandom(
                    std::ptr::null_mut(),
                    buf.as_mut_ptr(),
                    count as u32,
                    BCRYPT_USE_SYSTEM_PREFERRED_RNG,
                ),
                "BCryptGenRandom",
            )?;
        }
        Ok(buf)
    }
}
