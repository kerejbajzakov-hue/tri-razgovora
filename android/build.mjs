// Собирает APK без Gradle: npm run apk
// Нужны Android SDK (build-tools, platform) и Java из Android Studio.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const build = join(here, 'build');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const versionCode = version.split('.').reduce((sum, part) => sum * 100 + Number(part), 0);

const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const jdk = process.env.JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr';
const newest = (dir) => join(dir, readdirSync(dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1));
const tools = newest(join(sdk, 'build-tools'));
const androidJar = join(newest(join(sdk, 'platforms')), 'android.jar');
const run = (program, args) => execFileSync(program, args, { stdio: ['ignore', 'inherit', 'inherit'] });
const java = (name) => join(jdk, 'bin', name);

rmSync(build, { recursive: true, force: true });
mkdirSync(join(build, 'classes'), { recursive: true });

// 1. Берём те же файлы, что и на сайте.
for (const name of ['index.html', 'style.css', 'icon.svg', 'js']) {
  cpSync(join(root, name), join(build, 'assets', 'www', name), { recursive: true });
}

// 2. Собираем значок, тексты и манифест.
run(join(tools, 'aapt2'), ['compile', '--dir', join(here, 'res'), '-o', join(build, 'res.zip')]);
run(join(tools, 'aapt2'), ['link', '-o', join(build, 'raw.apk'), '-I', androidJar,
  '--manifest', join(here, 'AndroidManifest.xml'), '--java', join(build, 'gen'),
  '--min-sdk-version', '24', '--target-sdk-version', '34',
  '--version-code', String(versionCode), '--version-name', version, join(build, 'res.zip')]);

// 3. Переводим Java в формат Android.
run(java('javac'), ['--release', '11', '-encoding', 'UTF-8', '-classpath', androidJar, '-d', join(build, 'classes'),
  join(build, 'gen/kz/trirazgovora/app/R.java'), join(here, 'src/kz/trirazgovora/app/MainActivity.java')]);
const classDir = join(build, 'classes/kz/trirazgovora/app');
run(java('java'), ['-cp', join(tools, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '24',
  '--lib', androidJar, '--output', build, ...readdirSync(classDir).map((file) => join(classDir, file))]);
run(java('jar'), ['--update', '--file', join(build, 'raw.apk'), '-C', build, 'classes.dex', '-C', build, 'assets']);
// aapt2 на Windows пишет пути с обратной чертой, и Android не находит файлы. Поэтому кладём их через jar и проверяем.
const list = execFileSync(java('jar'), ['--list', '--file', join(build, 'raw.apk')], { encoding: 'utf8' });
if (!list.includes('assets/www/js/app.js')) throw new Error('В APK нет файлов продукта');

// 4. Подписываем. Ключ создаётся один раз и не попадает в репозиторий.
const keys = join(here, 'signing');
const store = join(keys, 'release.p12');
const passFile = join(keys, 'password.txt');
if (!existsSync(store)) {
  mkdirSync(keys, { recursive: true });
  writeFileSync(passFile, randomBytes(18).toString('hex'));
  run(java('keytool'), ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-alias', 'app', '-keyalg', 'RSA',
    '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Tri razgovora', '-storepass:file', passFile]);
}
const apk = join(root, 'dist', `tri-razgovora-${version}.apk`);
mkdirSync(join(root, 'dist'), { recursive: true });
run(join(tools, 'zipalign'), ['-f', '-p', '4', join(build, 'raw.apk'), join(build, 'aligned.apk')]);
const signer = ['-jar', join(tools, 'lib/apksigner.jar')];
run(java('java'), [...signer, 'sign', '--ks', store, '--ks-pass', `file:${passFile}`, '--out', apk, join(build, 'aligned.apk')]);
run(java('java'), [...signer, 'verify', '--print-certs', apk]);
console.log(`${apk}: ${Math.round(statSync(apk).size / 1024)} КБ`);
