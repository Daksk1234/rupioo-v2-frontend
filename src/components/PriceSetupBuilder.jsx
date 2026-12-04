import React,{useEffect,useRef,useState} from "react";
import PriceSetupView from "./PriceSetupView.jsx";
import {api} from "../lib/api.js";
import {calculatePricingPreview,defaultPriceReserves,minimumBasicSalePrice,productLandedPrice,pricingSetupMode,PROTECTED_PRICING_STYLE,reserveCoverageGaps,highestActiveGrade} from "../lib/protectedPriceSetup.js";
import {regularDiscounts,regularDiscountsChanged,validateRegularDiscounts,saveRegularDiscounts} from "../lib/regularPricingDiscounts.js";
import "../pricing-studio.css";

export default function PriceSetupBuilder({initialProduct=null,products=[],grades=[],rules=[],financialYear,commonDiscounts=null,onClose,onSaved,onCommonSaved}) {
  const dialog=useRef(null);
  const [options,setOptions]=useState(products),[product,setProduct]=useState(initialProduct),[search,setSearch]=useState("");
  const [name,setName]=useState(initialProduct?.priceListSettings?.name||(initialProduct?`${initialProduct.name} pricing`:""));
  const [mode,setMode]=useState(pricingSetupMode(initialProduct?.priceListSettings));
  const [mrp,setMrp]=useState(initialProduct?.priceListSettings?.mrp??initialProduct?.mrp??"");
  const [salePrice,setSalePrice]=useState(()=>initialProduct?(initialProduct.priceListSettings?.pricingStyle===PROTECTED_PRICING_STYLE?initialProduct.priceListSettings.salePrice:Math.max(minimumBasicSalePrice(productLandedPrice(initialProduct),initialProduct.minimumProfitPct||3),Number(initialProduct.minimumSalePrice||initialProduct.salePrice)||0)):"");
  const [commonProfile,setCommonProfile]=useState(commonDiscounts);
  const [reserves,setReserves]=useState(()=>regularDiscounts(commonDiscounts?.reserves||defaultPriceReserves(rules,[])));
  const [discountSaving,setDiscountSaving]=useState(false),[discountMessage,setDiscountMessage]=useState("");
  const [busy,setBusy]=useState(false),[searching,setSearching]=useState(false),[message,setMessage]=useState("");
  // A native modal stays in the viewport even when a theme filters the body.
  useEffect(()=>{dialog.current?.showModal();},[]);
  useEffect(()=>{
    if(!product)return;
    const config=product.priceListSettings;
    setName(config?.name||`${product.name} pricing`);
    setMode(pricingSetupMode(config));
    setMrp(config?.mrp??product.mrp??"");
    const margin=Math.max(3,Number(product.minimumProfitPct)||3);
    const minimum=minimumBasicSalePrice(productLandedPrice(product),margin);
    setSalePrice(config?.pricingStyle===PROTECTED_PRICING_STYLE?config.salePrice:Math.max(minimum,Number(product.minimumSalePrice||product.salePrice)||0));
    setMessage("");
  },[product?._id]);
  useEffect(()=>{
    if(!search.trim()){setOptions(products);setSearching(false);return;}
    let active=true;
    const timer=setTimeout(async()=>{setSearching(true);try{const result=await api(`/catalog/old-dms-price-list/products?q=${encodeURIComponent(search)}&financialYear=${encodeURIComponent(financialYear)}&limit=50`);if(active)setOptions(result.items||[]);}catch(e){if(active)setMessage(e.message);}finally{if(active)setSearching(false);}},300);
    return()=>{active=false;clearTimeout(timer);};
  },[search,financialYear,products]);
  const highest=highestActiveGrade(grades),gradeFloor=Number(highest?.discountPct)||0;
  const discountValidation=validateRegularDiscounts(reserves,rules);
  const discountsChanged=regularDiscountsChanged(reserves,commonProfile?.reserves||defaultPriceReserves(rules,[]));
  const pricingReserves=reserves;
  let preview=null,error="",gaps=[];
  if(product)try{
    preview=calculatePricingPreview({mode,salePrice,mrp,landedCost:productLandedPrice(product),gstRate:product.gstRate||0,reserves:pricingReserves,gradePct:gradeFloor,minimumProfitPct:Math.max(3,Number(product.minimumProfitPct)||3),gradeFloor});
    gaps=reserveCoverageGaps({...pricingReserves,gradePct:gradeFloor},rules,grades);
  }catch(e){error=e.message;}
  const changeMode=next=>{if(preview){setSalePrice(preview.salePrice);setMrp(preview.mrp);}setMode(next);};
  const changeReserves=next=>{setReserves(regularDiscounts(next));setDiscountMessage("");};
  const saveDiscounts=async()=>{
    if(busy||discountSaving||!discountsChanged||discountValidation.error||discountValidation.gaps.length)return;
    setDiscountSaving(true);setDiscountMessage("");
    try{
      const result=await saveRegularDiscounts({draft:reserves,profile:commonProfile,financialYear,rules},api);
      setCommonProfile(result);setReserves(regularDiscounts(result.reserves));
      setDiscountMessage(`Discount structure saved for all products.${result.needsPricing?.length?` ${result.needsPricing.length} products need pricing review.`:""}${result.cacheWarning?` ${result.cacheWarning}`:""}`);
      try{await onCommonSaved?.(result);}catch{setDiscountMessage("Discount structure saved. Refresh the Price List to load updated product prices.");}
    }catch(e){setDiscountMessage(e.message);}finally{setDiscountSaving(false);}
  };
  const save=async()=>{
    if(!preview||!preview.canSave||gaps.length||busy||discountSaving||discountsChanged)return;setBusy(true);setMessage("");
    try{
      await api(`/catalog/old-dms-price-list/products/${encodeURIComponent(product._id)}/pricing-setup`,{method:"POST",body:JSON.stringify({name,mode,salePrice:preview.salePrice,mrp:preview.mrp,expectedCommonVersion:commonProfile?.version||0,financialYear,expectedLandedCost:Number(productLandedPrice(product).toFixed(2)),expectedGstRate:Number(product.gstRate||0)})});
      await onSaved?.(product);onClose();
    }catch(e){setMessage(e.message);}finally{setBusy(false);}
  };
  return <PriceSetupView dialogRef={dialog}
    state={{product,options,search,name,mode,salePrice,mrp,preview,error,gaps,pricingReserves,reserves,busy:busy||discountSaving,searching,highest,gradeFloor,message,discountSaving,discountsChanged,discountValidation,discountMessage}}
    actions={{setProduct,setSearch,setName,changeMode,setSalePrice,setMrp,changeReserves,saveDiscounts,save,onClose}}/>;
}
