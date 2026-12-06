import React from "react";
import { useSearchParams } from "react-router-dom";
import SalesInvoicePage from "./SalesInvoicePage.jsx";
import OrderControlCenter from "./OrderControlCenter.jsx";
export function CreateOrderPage(){return <SalesInvoicePage orderMode key="create-order"/>;}
export function EditOrderPage({id}){return <SalesInvoicePage orderMode key={`edit-order-${id}`}/>;}
export default function SalesOrderPage(){
  const [params]=useSearchParams();
  if(params.get("edit"))return <EditOrderPage id={params.get("edit")}/>;
  if(params.get("create")==="1")return <CreateOrderPage/>;
  return <OrderControlCenter initialTab="ORDERS"/>;
}
