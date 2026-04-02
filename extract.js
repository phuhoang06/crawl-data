const fs = require('fs');
const cheerio = require('cheerio');
const html = fs.readFileSync('dump.html', 'utf-8');
const $ = cheerio.load(html);

const products = [];
$('.wrap-product, .item-grid-box, .product-card').each((i, el) => {
    if (i >= 5) return;
    
    const url = $(el).find('a').attr('href');
    const title = $(el).find('.product_title, .title, h3, h2').first().text().trim();
    const priceText = $(el).find('.product_current_price, .price').first().text().trim();
    const image = $(el).find('img').attr('src');
    
    // Fallback if structured selectors miss
    if (!title && !url) return;

    products.push({
        url: url ? (url.startsWith('http') ? url : 'https://fendory.com' + url) : null,
        title: title || 'Unknown Title',
        price: priceText || null,
        image: image || null
    });
});

console.log(JSON.stringify(products, null, 2));
