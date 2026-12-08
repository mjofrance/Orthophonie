const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const indexFile = path.join(root, 'index.html');
const outputFile = path.join(dataDir, 'catalogue.json');

function stripHtml(value) {
  return value.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"').replace(/&eacute;/gi, 'é').replace(/&Eacute;/gi, 'É').replace(/&egrave;/gi, 'è').replace(/&agrave;/gi, 'à').replace(/&ccedil;/gi, 'ç').replace(/\s+/g, ' ').trim();
}

function normalise(value) {
  return stripHtml(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function capitaliseCategory(folderName) {
  const words = folderName.replace(/[-_]+/g, ' ').trim().split(/\s+/);
  return words.map(word => word ? word.charAt(0).toUpperCase() + word.slice(1) : '').join(' ');
}

function extractStaticCategories(html) {
  const categories = new Map();
  const sectionPattern = /<section\b[^>]*class=["'][^"']*category[^"']*["'][^>]*>([\s\S]*?)<\/section>/gi;
  let sectionMatch;

  while ((sectionMatch = sectionPattern.exec(html)) !== null) {
    const sectionHtml = sectionMatch[1];
    const headingMatch = sectionHtml.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    if (!headingMatch) continue;

    const name = stripHtml(headingMatch[1]);
    const key = normalise(name);
    if (!key) continue;

    if (!categories.has(key)) categories.set(key, { name, items: [] });
    const category = categories.get(key);

    const linkPattern = /<li[^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let linkMatch;
    while ((linkMatch = linkPattern.exec(sectionHtml)) !== null) {
      const title = stripHtml(linkMatch[2]);
      const href = linkMatch[1].replace(/^\.\//, '');
      if (title && href && !category.items.some(item => item.href === href)) {
        category.items.push({ title, href, type: 'html' });
      }
    }
  }
  return categories;
}

function findJsonFiles(directory) {
  const results = [];
  if (!fs.existsSync(directory)) return results;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...findJsonFiles(fullPath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json') && entry.name !== 'catalogue.json') results.push(fullPath);
  }
  return results;
}

const categories = extractStaticCategories(fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '');

for (const jsonFile of findJsonFiles(dataDir)) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  } catch (error) {
    console.warn(`JSON ignoré (format invalide): ${path.relative(root, jsonFile)} — ${error.message}`);
    continue;
  }

  const type = String(data.type || '').toLowerCase();
  if (!['quiz', 'flashcards'].includes(type) || !data.title) {
    console.warn(`JSON ignoré (title/type attendu): ${path.relative(root, jsonFile)}`);
    continue;
  }

  const relativeJson = './' + path.relative(root, jsonFile).split(path.sep).join('/');
  const parentFolder = path.basename(path.dirname(jsonFile));
  const name = capitaliseCategory(parentFolder);
  const key = normalise(name);

  if (!categories.has(key)) categories.set(key, { name, items: [] });
  const category = categories.get(key);
  if (!category.items.some(item => item.href === relativeJson)) {
    category.items.push({ title: String(data.title), href: relativeJson, type });
  }
}

const catalogue = {
  categories: [...categories.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(category => ({
    name: category.name,
    items: category.items.sort((a, b) => a.title.localeCompare(b.title, 'fr'))
  }))
};

fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(outputFile, JSON.stringify(catalogue, null, 2) + '\n', 'utf8');
console.log(`Catalogue généré: ${path.relative(root, outputFile)} (${catalogue.categories.length} catégories)`);
