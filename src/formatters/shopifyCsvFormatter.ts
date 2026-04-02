import { createObjectCsvWriter } from 'csv-writer';
import type { Product } from '../domain/productSchema';

export async function writeShopifyCsv(products: Product[], outputPath: string) {
    if (!products || products.length === 0) {
        console.log("No products to write to CSV.");
        return;
    }

    const csvWriter = createObjectCsvWriter({
        path: outputPath,
        header: [
            { id: 'handle', title: 'Handle' },
            { id: 'title', title: 'Title' },
            { id: 'body', title: 'Body (HTML)' },
            { id: 'vendor', title: 'Vendor' },
            { id: 'type', title: 'Type' },
            { id: 'tags', title: 'Tags' },
            { id: 'published', title: 'Published' },
            { id: 'option1Name', title: 'Option1 Name' },
            { id: 'option1Value', title: 'Option1 Value' },
            { id: 'option2Name', title: 'Option2 Name' },
            { id: 'option2Value', title: 'Option2 Value' },
            { id: 'option3Name', title: 'Option3 Name' },
            { id: 'option3Value', title: 'Option3 Value' },
            { id: 'variantSku', title: 'Variant SKU' },
            { id: 'variantGrams', title: 'Variant Grams' },
            { id: 'variantInventoryTracker', title: 'Variant Inventory Tracker' },
            { id: 'variantInventoryQty', title: 'Variant Inventory Qty' },
            { id: 'variantInventoryPolicy', title: 'Variant Inventory Policy' },
            { id: 'variantFulfillmentService', title: 'Variant Fulfillment Service' },
            { id: 'variantPrice', title: 'Variant Price' },
            { id: 'variantCompareAtPrice', title: 'Variant Compare At Price' },
            { id: 'variantRequiresShipping', title: 'Variant Requires Shipping' },
            { id: 'variantTaxable', title: 'Variant Taxable' },
            { id: 'variantBarcode', title: 'Variant Barcode' },
            { id: 'imageSrc', title: 'Image Src' },
            { id: 'imagePosition', title: 'Image Position' },
            { id: 'imageAltText', title: 'Image Alt Text' },
            { id: 'giftCard', title: 'Gift Card' },
            { id: 'seoTitle', title: 'SEO Title' },
            { id: 'seoDescription', title: 'SEO Description' },
            { id: 'googleShoppingGoogleProductCategory', title: 'Google Shopping / Google Product Category' },
            { id: 'googleShoppingGender', title: 'Google Shopping / Gender' },
            { id: 'googleShoppingAgeGroup', title: 'Google Shopping / Age Group' },
            { id: 'googleShoppingMPN', title: 'Google Shopping / MPN' },
            { id: 'googleShoppingAdWordsGrouping', title: 'Google Shopping / AdWords Grouping' },
            { id: 'googleShoppingAdWordsLabels', title: 'Google Shopping / AdWords Labels' },
            { id: 'googleShoppingCondition', title: 'Google Shopping / Condition' },
            { id: 'googleShoppingCustomProduct', title: 'Google Shopping / Custom Product' },
            { id: 'googleShoppingCustomLabel0', title: 'Google Shopping / Custom Label 0' },
            { id: 'googleShoppingCustomLabel1', title: 'Google Shopping / Custom Label 1' },
            { id: 'googleShoppingCustomLabel2', title: 'Google Shopping / Custom Label 2' },
            { id: 'googleShoppingCustomLabel3', title: 'Google Shopping / Custom Label 3' },
            { id: 'googleShoppingCustomLabel4', title: 'Google Shopping / Custom Label 4' },
            { id: 'variantImage', title: 'Variant Image' },
            { id: 'variantWeightUnit', title: 'Variant Weight Unit' },
            { id: 'variantTaxCode', title: 'Variant Tax Code' },
            { id: 'costPerItem', title: 'Cost per item' },
            { id: 'status', title: 'Status' },
        ]
    });

    const records: any[] = [];

    for (const product of products) {
        // Base handle extraction from URL or Title
        let handle = "";
        const urlMatch = product.url.match(/\/(?:products|product|campaign)\/([^\/\?]+)/);
        if (urlMatch) {
            handle = urlMatch[1];
        } else {
            handle = product.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        }

        const isMultiVariant = product.variants && product.variants.length > 0;
        
        if (isMultiVariant) {
             let firstRow = true;
             for (let i = 0; i < product.variants!.length; i++) {
                 const variant = product.variants![i];
                 
                 // Map options record to option1, option2, option3
                 const optionKeys = Object.keys(variant.options || {});
                 const opt1Key = optionKeys[0] || "Title";
                 const opt1Val = variant.options[opt1Key] || "Default Title";
                 const opt2Key = optionKeys[1] || "";
                 const opt2Val = opt2Key ? variant.options[opt2Key] : "";
                 const opt3Key = optionKeys[2] || "";
                 const opt3Val = opt3Key ? variant.options[opt3Key] : "";

                 const record: any = {
                     handle: handle,
                     // Only print title, body, vendor etc on the first row of a product to match Shopify spec
                     title: firstRow ? product.title : "",
                     body: firstRow ? ((product as any).description || `<p><a href="${product.url}">View Product</a></p>`) : "",
                     vendor: firstRow ? "Imported" : "",
                     type: firstRow ? "" : "",
                     tags: firstRow ? "" : "",
                     published: firstRow ? "TRUE" : "",
                     
                     // Options
                     option1Name: opt1Key,
                     option1Value: opt1Val,
                     option2Name: opt2Key,
                     option2Value: opt2Val,
                     option3Name: opt3Key,
                     option3Value: opt3Val,
                     
                     variantSku: variant.sku || `${handle}-${i}`,
                     variantGrams: "0",
                     variantInventoryTracker: "shopify",
                     variantInventoryQty: "100",
                     variantInventoryPolicy: "deny",
                     variantFulfillmentService: "manual",
                     variantPrice: variant.price || product.price,
                     variantCompareAtPrice: (variant as any).originalPrice || "",
                     variantRequiresShipping: "TRUE",
                     variantTaxable: "TRUE",
                     
                     // Images - usually first row gets all images, or we distribute them
                     imageSrc: firstRow && product.images.length > 0 ? product.images[0] : "",
                     imagePosition: firstRow && product.images.length > 0 ? "1" : "",
                     
                     status: firstRow ? "active" : ""
                 };
                 
                 records.push(record);
                 firstRow = false;
             }
             
             // Add extra rows for additional images if any (without variant data)
             if (product.images.length > 1) {
                 for (let i = 1; i < product.images.length; i++) {
                      records.push({
                          handle: handle,
                          imageSrc: product.images[i],
                          imagePosition: (i + 1).toString()
                      });
                 }
             }

        } else {
            // Single variant product
            records.push({
                handle: handle,
                title: product.title,
                body: (product as any).description || `<p><a href="${product.url}">View Product</a></p>`,
                vendor: "Imported",
                published: "TRUE",
                option1Name: "Title",
                option1Value: "Default Title",
                variantSku: `${handle}-01`,
                variantGrams: "0",
                variantInventoryTracker: "shopify",
                variantInventoryQty: "100",
                variantInventoryPolicy: "deny",
                variantFulfillmentService: "manual",
                variantPrice: product.price,
                variantRequiresShipping: "TRUE",
                variantTaxable: "TRUE",
                imageSrc: product.images.length > 0 ? product.images[0] : "",
                imagePosition: product.images.length > 0 ? "1" : "",
                status: "active"
            });
            
             // Add extra rows for additional images
             if (product.images.length > 1) {
                 for (let i = 1; i < product.images.length; i++) {
                      records.push({
                          handle: handle,
                          imageSrc: product.images[i],
                          imagePosition: (i + 1).toString()
                      });
                 }
             }
        }
    }

    await csvWriter.writeRecords(records);
    console.log(`[Shopify CSV Formatter] Successfully wrote ${records.length} lines to ${outputPath}`);
}
