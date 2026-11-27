using System;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEditor.XR.Management;
using UnityEngine.XR.ARCore;

public static class AndroidBuild
{
    [MenuItem("Carrot Crossing/Build Android APK")]
    public static void Build()
    {
        if (!EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android))
            throw new InvalidOperationException("Install Android Build Support in Unity Hub.");
        var settings = XRGeneralSettingsPerBuildTarget.XRGeneralSettingsForBuildTarget(BuildTargetGroup.Android);
        if (settings == null || settings.Manager == null ||
            settings.Manager.activeLoaders.Count == 0 ||
            !System.Linq.Enumerable.Any(settings.Manager.activeLoaders, loader => loader is ARCoreLoader))
            throw new InvalidOperationException("Enable ARCore in Project Settings > XR Plug-in Management > Android first.");

        PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, "com.ovirangnekar.carrotcrossing");
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
        PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
        PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
        PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.OpenGLES3 });
        PlayerSettings.SetMobileMTRendering(BuildTargetGroup.Android, false);
        System.IO.Directory.CreateDirectory("Builds");
        var report = BuildPipeline.BuildPlayer(new[] { "Assets/Scenes/Crossing.unity" },
            "Builds/CarrotCrossing.apk", BuildTarget.Android, BuildOptions.None);
        if (report.summary.result != BuildResult.Succeeded)
            throw new InvalidOperationException("APK build failed. See the Unity Console for details.");
        Debug.Log("Built Builds/CarrotCrossing.apk");
    }
}
