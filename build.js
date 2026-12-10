/* Rebuild public/index.html mula sa template + css (inline lahat). */
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const tpl = fs.readFileSync(path.join(dir, 'public/index.template.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'public/styles.css'), 'utf8');
const fav = fs.readFileSync(path.join(dir, 'assets.inc'), 'utf8').trim().split('=').slice(1).join('=');
const logo = fs.readFileSync(path.join(dir, 'logo.inc'), 'utf8').trim();
const head = '<link rel="icon" type="image/jpeg" href="' + fav + '">\n<style>\n' + css.replace('__LOGO__', logo) + '\n</style>';
const out = tpl.replace('<!--FONTS_AND_STYLES-->', head).replace('<!--SCRIPTS-->', '<script src="/app.js"></script>');
fs.writeFileSync(path.join(dir, 'public/index.html'), out);
console.log('✔ rebuilt public/index.html (' + out.length + ' bytes)');
