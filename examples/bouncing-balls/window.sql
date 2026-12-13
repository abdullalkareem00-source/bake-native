-- Set __PID__, __START_NS__, __END_NS__ and __LAYER__ for one constant-count
-- window. Use BOOTTIME and the full layer name from the trace. Set
-- __HWC_PROCESS__ to the device's hardware-composer service process name.
WITH bounds(lo, hi) AS (VALUES (__START_NS__, __END_NS__)),
app AS (
  SELECT upid FROM process, bounds WHERE pid = __PID__
    AND (start_ts IS NULL OR start_ts <= lo) AND (end_ts IS NULL OR end_ts >= hi)
),
scopes AS (
  SELECT upid, 'app' AS scope FROM app
  UNION ALL
  SELECT upid, 'surfaceflinger' FROM process WHERE name IN ('surfaceflinger', '/system/bin/surfaceflinger')
  UNION ALL
  SELECT upid, 'composer' FROM process WHERE name = '__HWC_PROCESS__'
),
cpu AS (
  SELECT scope, sum(min(s.ts + s.dur, hi) - max(s.ts, lo)) * 1000.0 / (hi-lo) AS ms_per_second
  FROM sched s JOIN thread USING (utid) JOIN scopes USING (upid) CROSS JOIN bounds
  WHERE s.dur > 0 AND s.ts < hi AND s.ts + s.dur > lo
  GROUP BY scope
),
surface AS (
  SELECT display_frame_token, present_type, dur FROM actual_frame_timeline_slice JOIN app USING (upid)
  WHERE layer_name = '__LAYER__'
),
tokens AS (
  SELECT DISTINCT display_frame_token FROM surface
  WHERE display_frame_token > 0 AND present_type != 'Dropped Frame' AND dur > 0
),
display AS (
  SELECT max(ts + dur) AS shown FROM actual_frame_timeline_slice JOIN tokens USING (display_frame_token)
  WHERE layer_name IS NULL AND dur > 0 AND present_type IN ('On-time Present','Early Present','Late Present')
  GROUP BY display_frame_token
),
frames AS (SELECT DISTINCT shown FROM display, bounds WHERE lo <= shown AND shown < hi),
points AS (
  SELECT shown AS ts FROM frames UNION SELECT lo FROM bounds UNION SELECT hi FROM bounds
),
gaps AS (SELECT ts - lag(ts) OVER (ORDER BY ts) AS ns FROM points)
SELECT (SELECT count(*) FROM frames) AS presentations,
       (SELECT count(*) FROM frames) * 1e9 / (hi-lo) AS presented_fps,
       (SELECT count(*) FROM gaps WHERE ns > 25000000) AS late_intervals,
       (SELECT count(ns) FROM gaps) AS intervals_including_edges,
       (SELECT max(ns) FROM gaps) / 1e6 AS worst_gap_ms,
       (SELECT ms_per_second FROM cpu WHERE scope = 'app') AS app_cpu_ms_per_second,
       (SELECT ms_per_second FROM cpu WHERE scope = 'surfaceflinger') AS surfaceflinger_cpu_ms_per_second,
       (SELECT ms_per_second FROM cpu WHERE scope = 'composer') AS composer_cpu_ms_per_second,
       (SELECT count(*) FROM gpu_slice WHERE dur > 0 AND ts < hi AND ts + dur > lo) AS device_gpu_slices
FROM bounds, trace_bounds
WHERE hi > lo AND lo >= trace_bounds.start_ts AND hi <= trace_bounds.end_ts
  AND (SELECT count(*) FROM app) = 1 AND EXISTS (SELECT 1 FROM surface)
  AND EXISTS (SELECT 1 FROM sched WHERE dur > 0 AND ts < hi AND ts + dur > lo);
