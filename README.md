
# Sabari Retail AR App

## Android Build Troubleshooting

### Error: "Using flatDir should be avoided..."

This error occurs in Android Studio when the `build.gradle` file uses `flatDir` for repositories. This is discouraged in newer Gradle versions because it doesn't support dependency metadata (POM files), causing builds to fail if dependencies are not found.

**How to Fix:**

1. Open your **Android project** in Android Studio.
2. Locate the `build.gradle` file (usually in the `app` folder or the project root).
3. Find the `repositories` block.

**If you see this:**
```gradle
repositories {
    flatDir {
        dirs 'libs'
    }
}
```

**Change it to this (Standard):**
Most projects should just use Google and Maven Central.
```gradle
repositories {
    google()
    mavenCentral()
}
```

**If you explicitly need local .aar files:**
Make sure you are not relying on `flatDir` for libraries that have their own internet dependencies. If you are using a wrapper or template, try updating the Gradle version or the template configuration.

### Warning: "npm warn deprecated node-domexception@1.0.0"

You may see a warning during installation or build:
`npm warn deprecated node-domexception@1.0.0: Use your platform's native DOMException instead`

**This is harmless.**
This warning typically originates from internal build tools or testing libraries (like Jest) that rely on an older polyfill. Since modern environments (Node.js and Browsers) provide `DOMException` natively, the package is deprecated. It does **not** affect the runtime behavior of your application or the generated APK. You can safely ignore it.
