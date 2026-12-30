// Compare the real climate.air commands with the game packets without a DOM or a raster surface.
// Seasonal art is asynchronous. These synchronous samples never load or inspect image pixels.
const fs = require('node:fs');
const vm = require('node:vm');
const file = require.resolve('../../braid/climate.js');
const script = new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file });

module.exports = function climateAir(query, { reduced = false } = {}) {
  const page = {
    URLSearchParams,
    location: { search: '?terrainArt=normandy&' + query },
    matchMedia: q => ({ matches: reduced && q.includes('reduced-motion') }),
    Image: class {}
  };
  script.runInNewContext(page);
  return page.BraidClimate;
};
