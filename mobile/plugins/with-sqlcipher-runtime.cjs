const { withAppBuildGradle } = require("expo/config-plugins");

const marker = "// Package SQLCipher's native OpenSSL runtime.";
const packaging = `
${marker}
// Match the OpenSSL prefab used by Expo SQLite 56.0.6. Its AAR stores the
// shared library under prefab, outside Android's standard JNI directory.
def sqlCipherPrefab = configurations.create('sqlCipherPrefab') {
    canBeConsumed = false
    transitive = false
}
dependencies.add(sqlCipherPrefab.name, 'io.github.ronickg:openssl:3.3.2-1@aar')

def sqlCipherJniDirectory = layout.buildDirectory.dir('generated/sqlcipherJni')
def prepareSqlCipherJni = tasks.register('prepareSqlCipherJni', Sync) {
    from({ zipTree(sqlCipherPrefab.singleFile) }) {
        include 'prefab/modules/crypto/libs/android.*/libcrypto.so'
        includeEmptyDirs = false
        eachFile { file ->
            def abi = file.relativePath.segments[-2].substring('android.'.length())
            file.path = abi + '/libcrypto.so'
        }
    }
    into sqlCipherJniDirectory
}
android.sourceSets.main.jniLibs.srcDir(sqlCipherJniDirectory)
tasks.named('preBuild').configure { dependsOn prepareSqlCipherJni }
`;

module.exports = function withSqlCipherRuntime(config) {
  return withAppBuildGradle(config, (result) => {
    if (result.modResults.language !== "groovy") {
      throw new Error("SQLCipher runtime packaging requires the Expo Groovy app build file.");
    }
    if (!result.modResults.contents.includes(marker)) {
      result.modResults.contents += packaging;
    }
    return result;
  });
};
