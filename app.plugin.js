// Expo config plugin for WatermelonDB
//
// Usage (app.json / app.config.js):
//   "plugins": ["@nozbe/watermelondb"]
//   "plugins": [["@nozbe/watermelondb", { "jsi": false }]]  // skip Android JSI setup
//
// iOS: adds the `simdjson` pod (from NPM-vendored @nozbe/simdjson) required by WatermelonDB.podspec
// Android: the main module is autolinked. With `jsi: true` (default), also links the JSI module
//   (native/android-jsi): settings.gradle, app/build.gradle, MainApplication and Proguard rules.
const fs = require('fs')
const path = require('path')

function requireConfigPlugins() {
  try {
    return require('expo/config-plugins')
  } catch (e) {
    // WatermelonDB may be symlinked/outside the app's node_modules - resolve from the app instead
    return require(require.resolve('expo/config-plugins', { paths: [process.cwd()] }))
  }
}

const {
  withDangerousMod,
  withSettingsGradle,
  withAppBuildGradle,
  withMainApplication,
  WarningAggregator,
} = requireConfigPlugins()

// Read from package.json, so the plugin works under any package name (forks, npm aliases)
const PACKAGE_NAME = require('./package.json').name
const MARKER = `// ${PACKAGE_NAME}`

// ---------- iOS ----------

const withSimdjsonPod = (config) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const { projectRoot, platformProjectRoot } = cfg.modRequest
      const podfilePath = path.join(platformProjectRoot, 'Podfile')
      let podfile = fs.readFileSync(podfilePath, 'utf8')
      if (podfile.includes("pod 'simdjson'")) {
        return cfg
      }

      const simdjsonDir = path.dirname(
        require.resolve('@nozbe/simdjson/package.json', { paths: [projectRoot, __dirname] }),
      )
      const relativePath = path.relative(platformProjectRoot, simdjsonDir).split(path.sep).join('/')
      const podLine = `  pod 'simdjson', path: '${relativePath}', modular_headers: true ${MARKER.replace('//', '#')}`

      const updated = podfile.replace(/(\n\s*use_expo_modules!.*\n)/, `$1${podLine}\n`)
      if (updated === podfile) {
        throw new Error(
          `[${PACKAGE_NAME}] Could not find use_expo_modules! in Podfile. Add this line to your target manually:\n${podLine}`,
        )
      }
      fs.writeFileSync(podfilePath, updated)
      return cfg
    },
  ])

// ---------- Android (JSI) ----------

// Path to native/android-jsi relative to the android/ folder, so the generated settings.gradle
// is portable, and works regardless of the package's name or where it's installed
const settingsGradleSnippet = (platformProjectRoot) => {
  const jsiDir = path.join(__dirname, 'native', 'android-jsi')
  const relativePath = path.relative(platformProjectRoot, jsiDir).split(path.sep).join('/')
  return `
${MARKER}
include ':watermelondb-jsi'
project(':watermelondb-jsi').projectDir = new File(rootDir, '${relativePath}')
`
}

const withJsiSettingsGradle = (config) =>
  withSettingsGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(':watermelondb-jsi')) {
      cfg.modResults.contents += settingsGradleSnippet(cfg.modRequest.platformProjectRoot)
    }
    return cfg
  })

const withJsiAppBuildGradle = (config) =>
  withAppBuildGradle(config, (cfg) => {
    const contents = cfg.modResults.contents
    if (contents.includes(':watermelondb-jsi')) {
      return cfg
    }
    const updated = contents.replace(
      /\ndependencies\s*\{\n/,
      (match) => `${match}    implementation project(':watermelondb-jsi') ${MARKER}\n`,
    )
    if (updated === contents) {
      throw new Error(
        `[${PACKAGE_NAME}] Could not find dependencies block in app/build.gradle. Add manually: implementation project(':watermelondb-jsi')`,
      )
    }
    cfg.modResults.contents = updated
    return cfg
  })

const withJsiMainApplication = (config) =>
  withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents
    if (contents.includes('WatermelonDBJSIPackage')) {
      return cfg
    }

    const isKotlin = cfg.modResults.language === 'kt'
    const importLine = isKotlin
      ? 'import com.nozbe.watermelondb.jsi.WatermelonDBJSIPackage'
      : 'import com.nozbe.watermelondb.jsi.WatermelonDBJSIPackage;'
    const addLine = isKotlin
      ? `add(WatermelonDBJSIPackage()) ${MARKER}`
      : `packages.add(new WatermelonDBJSIPackage()); ${MARKER}`
    const packageListRegex = isKotlin
      ? /(PackageList\(this\)\.packages\.apply\s*\{\n)/
      : /(List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);\n)/

    if (!packageListRegex.test(contents)) {
      WarningAggregator.addWarningAndroid(
        PACKAGE_NAME,
        `Could not add WatermelonDBJSIPackage to MainApplication automatically. Add it to your package list manually, or JSI will not be available on Android.`,
      )
      return cfg
    }

    contents = contents.replace(packageListRegex, `$1          ${addLine}\n`)
    contents = contents.replace(/^(package [^\n]+\n)/m, `$1\n${importLine}\n`)
    cfg.modResults.contents = contents
    return cfg
  })

const PROGUARD_RULE = '-keep class com.nozbe.watermelondb.** { *; }'

const withProguardRules = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro')
      const contents = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
      if (!contents.includes(PROGUARD_RULE)) {
        fs.writeFileSync(file, `${contents}\n# ${PACKAGE_NAME}\n${PROGUARD_RULE}\n`)
      }
      return cfg
    },
  ])

const withWatermelonDB = (config, options = {}) => {
  const { jsi = true } = options || {}

  config = withSimdjsonPod(config)

  if (jsi) {
    config = withJsiSettingsGradle(config)
    config = withJsiAppBuildGradle(config)
    config = withJsiMainApplication(config)
    config = withProguardRules(config)
  }

  return config
}

module.exports = withWatermelonDB
