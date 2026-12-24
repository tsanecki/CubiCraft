const fs = require('node:fs');
const path = require('node:path');

// Fail the distribution build before the installer/AppImage is generated
// if electron-builder has pruned any of the renderer's required files.
module.exports = async function verifyPackage(context) {
  const root = path.join(context.appOutDir, 'resources', 'app');
  const requireFile = relative => {
    const file = path.join(root, relative);
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing packaged file: ${relative}`);
    }
  };
  const requireTree = (source, relative) => {
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
      const target = path.join(relative, entry.name);
      if (entry.isDirectory()) requireTree(path.join(source, entry.name), target);
      else if (entry.isFile()) requireFile(target);
    }
  };
  const project = context.packager.projectDir;
  requireTree(path.join(project, 'src'), 'src');
  requireFile('LICENSE');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  requireFile(manifest.main);
  for (const dependency of Object.keys(manifest.dependencies)) {
    requireFile(path.join('node_modules', dependency, 'package.json'));
  }
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const importMap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  for (const target of Object.values(importMap.imports)) {
    const relative = path.normalize(path.join('src', target));
    if (target.endsWith('/')) {
      if (!fs.statSync(path.join(root, relative), { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error(`Missing packaged import directory: ${relative}`);
      }
    } else requireFile(relative);
  }
  requireFile('node_modules/manifold-3d/manifold.wasm');
  // Sharp is a transitive dependency of manifold-3d. Verify the cross-build
  // includes the actual Windows .node and DLL files, not Linux shared objects.
  const sharpPackage = context.electronPlatformName === 'win32'
    ? '@img/sharp-win32-x64' : '@img/sharp-linux-x64';
  const sharpPath = path.join('node_modules', sharpPackage);
  requireFile(path.join(sharpPath, 'package.json'));
  requireTree(path.join(project, sharpPath, 'lib'), path.join(sharpPath, 'lib'));
  if (context.electronPlatformName === 'win32') {
    const linuxPackages = ['@img/sharp-linux-x64', '@img/sharp-libvips-linux-x64'];
    for (const name of linuxPackages) {
      if (fs.existsSync(path.join(root, 'node_modules', name))) {
        throw new Error(`Unexpected Linux dependency in Windows package: ${name}`);
      }
    }
  } else {
    const libvips = path.join('node_modules', '@img', 'sharp-libvips-linux-x64');
    requireFile(path.join(libvips, 'package.json'));
    requireTree(path.join(project, libvips, 'lib'), path.join(libvips, 'lib'));
  }
  // Addons may themselves import other modules from the same directory tree.
  requireTree(path.join(project, 'node_modules', 'three', 'examples', 'jsm'),
    path.join('node_modules', 'three', 'examples', 'jsm'));
};
