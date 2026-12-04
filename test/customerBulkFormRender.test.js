import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";
import {customerFillFields} from "../src/lib/customerFormRules.js";

test("bulk full preview renders the actual Create Customer fields and both previews offer every fillable field", async () => {
  const server=await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true},appType:"custom"});
  try {
    const {blankCustomer,CustomerFormFields,CustomerBulkFullReviewModal,CustomerBulkReviewModal}=await server.ssrLoadModule("/src/pages/CustomerPage.jsx");
    const {default:GstFetchButton}=await server.ssrLoadModule("/src/components/GstFetchButton.jsx");
    const form=blankCustomer(),noop=()=>{},firmLocation={city:"Guwahati"};
    const props={form,setForm:noop,change:noop,edit:null,searchGst:noop,lookupPincode:noop,selectArea:noop,
      companyAreas:[],ownerAreas:[],assignment:{users:[],requiresSelection:false},loadAssignment:noop,firmLocation,
      deliveryMode:"PENDING",transportRequired:false,transporterBusy:false,transporterMatches:[],transporterMatchType:"NONE",
      grades:[],setGrades:noop,updateBank:noop,changeBankIfsc:noop,lookupIfsc:noop,removeBank:noop,addBank:noop,captureGeo:noop,autoFocusGst:false};
    const main=renderToStaticMarkup(React.createElement(CustomerFormFields,props));
    const creditor=renderToStaticMarkup(React.createElement(CustomerFormFields,{...props,form:{...form,partyType:'CREDITOR',pincode:'781001'},assignment:{users:[],requiresSelection:true}}));
    assert.ok(creditor.includes('No salesperson assignment is required'));
    assert.ok(!creditor.includes('Assigned Sales Person *'));
    assert.ok(!creditor.includes('is not assigned to any Sales'));
    assert.ok(!creditor.includes('Multiple Sales Persons are assigned'));
    assert.ok(main.includes('Assigned Sales Person *'));
    const review={rows:[{...form,sourceRow:2}],fileName:"customers.csv"};
    const full=renderToStaticMarkup(React.createElement(CustomerBulkFullReviewModal,{review,grades:[],setGrades:noop,firmLocation,lookupCustomerGst:noop,onApplyAll:noop,onChangeRow:noop,onRemoveRow:noop,onImport:noop,onClose:noop,onBack:noop}));
    assert.ok(full.includes(main),"Full bulk preview must contain exactly the shared main form markup");
    for(const label of ["Company Information","Personal Information","Assignment","Bank Accounts","Commercial &amp; Other Information","Opening Balance / Accounting"]) assert.ok(main.includes(label),label);
    assert.ok(!full.includes("Original Uploaded Row"));
    assert.ok(!main.includes("Grade Discount %"));assert.ok(!main.includes("Due Date"));
    const quick=renderToStaticMarkup(React.createElement(CustomerBulkReviewModal,{review,onApplyAll:noop,onChangeGst:noop,onChangeRow:noop,onRemoveRow:noop,onContinue:noop,onClose:noop}));
    for(const markup of [quick,full]) {
      for(const field of customerFillFields) assert.ok(markup.includes(`value="${field.key}"`),`${field.key} must be available in each fill-all dropdown`);
      assert.ok(markup.includes('aria-label="Value for all customers"'));
      assert.ok(markup.includes('type="submit"'));assert.ok(markup.includes(">Enter</button>"));
    }
    const find = (node, predicate) => {
      if (!React.isValidElement(node)) return null;
      if (predicate(node)) return node;
      for (const child of React.Children.toArray(node.props.children)) {
        const found=find(child,predicate);if(found)return found;
      }
      return null;
    };
    const calls=[];
    let tree;
    function CaptureForm() {
      tree=CustomerFormFields({...props,form:{...form,gstin:"18AKRPJ2121L2ZX"},change:(key,value)=>calls.push(["change",key,value]),searchGst:value=>calls.push(["lookup",value])});
      return tree;
    }
    renderToStaticMarkup(React.createElement(CaptureForm));
    const gstLabel=find(tree,node=>node.type==="label" && String(React.Children.toArray(node.props.children)[0]).trim()==="GSTIN *");
    const gstInput=find(gstLabel,node=>node.type==="input");
    gstInput.props.onChange({target:{value:"18 akrpj2121l2zx"}});
    assert.deepEqual(calls,[["change","gstin","18AKRPJ2121L2ZX"]],"Typing must not fetch until the button is clicked");
    const gstButton=find(gstLabel,node=>node.type===GstFetchButton);
    assert.ok(gstButton,"Fetch GST Details button must sit beside the GSTIN input");
    gstButton.props.onFetch("18AKRPJ2121L2ZX");
    assert.deepEqual(calls.at(-1),["lookup","18AKRPJ2121L2ZX"]);
    calls.length=0;gstInput.props.onChange({target:{value:"18AKR"}});
    assert.deepEqual(calls,[["change","gstin","18AKR"]]);
    for(const markup of [main,quick,full])assert.ok(markup.includes("Fetch GST Details"));
  } finally {await server.close();}
});
