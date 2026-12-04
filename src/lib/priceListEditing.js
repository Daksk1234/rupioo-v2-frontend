import {productLandedPrice} from "./protectedPriceSetup.js";

export function basicPriceSetupPayload({row,salePrice,common,financialYear}) {
  return {
    name:row.priceListSettings?.name||`${row.name} pricing`,
    mode:"SALE_TO_MRP",salePrice:Number(salePrice),
    expectedCommonVersion:common?.version||0,financialYear,
    expectedLandedCost:Number(productLandedPrice(row).toFixed(2)),expectedGstRate:Number(row.gstRate||0),
  };
}
