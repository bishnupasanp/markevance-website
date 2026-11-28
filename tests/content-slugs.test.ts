import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

// Two entries with the same slug make the build silently drop one page.
test('every Insights and case-study entry has a unique slug', () => {
  for (const folder of ['src/content/insights', 'src/content/case-studies']) {
    const seen = new Map<string, string>();
    for (const file of readdirSync(folder).filter((name) =>
      name.endsWith('.md'),
    )) {
      const slug =
        readFileSync(`${folder}/${file}`, 'utf8').match(
          /^slug:\s*['"]?([^'"\n]+)/m,
        )?.[1] ?? file.replace(/\.md$/, '');
      assert.ok(
        !seen.has(slug),
        `${folder}: ${file} and ${seen.get(slug)} share slug ${slug}`,
      );
      seen.set(slug, file);
    }
  }
});
