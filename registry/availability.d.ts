// Support for the primary operation of each published module. Unlisted platforms inherit
// the registry's implementation targets. These type exports leave published archives intact.

/** @platform windows unavailable
 * @platform ios 17+
 * @platform mac 14+
 */
export type { Location } from './modules/location/Location.native';

/** @platform windows unavailable
 * @platform web unavailable
 */
export type { Biometrics } from './modules/biometrics/Biometrics.native';

/** @platform windows unavailable
 * @platform web unavailable
 */
export type { StoreReview } from './modules/store-review/StoreReview.native';

/** @platform web unavailable */
export type { SecureStorage } from './modules/secure-storage/SecureStorage.native';

/** @platform web unavailable */
export type { Sqlite } from './modules/sqlite/Sqlite.native';

/** @platform mac unavailable
 * @platform windows unavailable
 * @platform web React
 */
export type { WebView } from './modules/web-view/WebView.native';

/** @platform mac unavailable
 * @platform windows unavailable
 * @platform web React
 */
export type { CameraView } from './modules/camera-view/CameraView.native';

/** @platform mac unavailable
 * @platform windows unavailable
 * @platform web React
 */
export type { EnrichedMarkdown } from './modules/enriched-markdown/EnrichedMarkdown.native';

/** @platform windows unavailable */
export type { Share } from './modules/share/Share.native';

/** @platform ios 27.1+
 * @platform android 11+
 * @platform mac unavailable
 * @platform windows unavailable
 * @platform web unavailable
 */
export type { Hinge } from './modules/hinge/Hinge.native';
