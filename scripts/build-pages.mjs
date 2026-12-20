import { buildStaticSite } from './static-site.mjs';
const base = (process.argv[2] ?? '/damvi').replace(/\/$/, '');
await buildStaticSite({output:'dist/pages',base,layout:'pages',preview:true});

import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Keep blog files out of the independent Beget build. Only localize links
// for routes that exist on Pages (some legal documents are live-only).
const { routes } = JSON.parse(await readFile('dist/pages/route-map.json', 'utf8'));
async function publishBlog(dir) {
  const output = join('dist/pages', dir);
  await mkdir(output, { recursive: true });
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    const target = join(output, entry.name);
    if (entry.isSymbolicLink() || entry.name.startsWith('.')) throw Error(file);
    if (entry.isDirectory()) {
      await publishBlog(file);
    } else if (entry.isFile() && entry.name === 'index.html') {
      const html = await readFile(file, 'utf8');
      if (!html.includes('<meta name="robots" content="noindex, nofollow">')) throw Error(file);
      await writeFile(target, html.replace('</head>',`<meta name="damvi-pages-base" content="${base}"><script type="module" src="${base}/blog-callback-preview.js"></script></head>`).replace(/href="https:\/\/damvi\.ru(\/[^"#?]*)/g,
        (match, path) => routes.includes(path) ? 'href="' + base + path : match));
    } else if (entry.isFile() && dir.startsWith('blog/media') &&
               /\.(css|js|svg|woff2|txt)$/.test(entry.name)) {
      await cp(file, target);
    } else {
      throw Error('Unexpected blog file: ' + file);
    }
  }
}
await publishBlog('blog');

await writeFile('dist/pages/blog-callback-preview.js', `import { configureCallback } from './contact-form.js';\nimport { setupBlogReturn } from './blog-return.js';\nconfigureCallback({preview:true,consentHref:${JSON.stringify(base+'/consent')}});\nsetupBlogReturn(${JSON.stringify(base+'/blog')});\n`);
