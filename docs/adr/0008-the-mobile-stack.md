# The mobile stack

`apps/mobile` is an Expo SDK 57 React Native app (React Native 0.86.3, React 19.3, New Architecture) written in TypeScript, consuming `packages/contracts` directly. Navigation is Expo Router; server state is TanStack Query; the player and queue use Zustand plus `expo-audio` for background playback, lock-screen controls, and the queue. Styling is React Native `StyleSheet` over the typed token module from `packages/tokens`, dark only.

The credential record, the access pair and the refresh token, lives in `expo-secure-store`; the access token renews silently before its deadline. Distribution in v1 is the signed, sideloaded Android APK; [the Android release runbook](../runbooks/android-release.md) owns the procedure. The code stays cross-platform but iOS is not built or tested.
