# Lantern Run for Android

Open the repository root in Unity Hub using Unity 2022.3.62f1, the project version pinned in ProjectSettings. Install Android Build Support, Android SDK & NDK Tools, and OpenJDK alongside the editor.

- For keyboard practice, open Assets/Scenes/Crossing.unity and press Play. Use WASD or the arrow keys and Space to hop.
- For your Galaxy M22, switch the build platform to Android. In Project Settings → XR Plug-in Management → Android, enable ARCore and Initialize XR on Startup. Use the built-in render pipeline and Input Manager or Both.
- Choose Carrot Crossing → Build Android APK. Install Builds/CarrotCrossing.apk, update Google Play Services for AR if needed, and grant camera access.
- Aim at a textured floor. When the floor is detected, face a clear 4.8 metre path and tap Place crossing. The virtual road and river use the measured floor height and the actual floor shows between them. Use Rescan floor to place elsewhere.
- Walk through a gap in traffic, collect the coins and move with a log to cross the river. Turn around at the end. The traffic increases in speed as you repeat the crossing.
