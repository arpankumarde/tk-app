/**
 * Whether paid content screens (test attempt and results, live portal, course
 * player, study note reader and text notes) block screenshots and screen
 * recording. Set to false to allow them; every protected screen and modal
 * reads this through hooks/usePreventScreenCapture.ts and hooks/useSecureModal.ts.
 */
export const SCREEN_CAPTURE_BLOCKED = true;
