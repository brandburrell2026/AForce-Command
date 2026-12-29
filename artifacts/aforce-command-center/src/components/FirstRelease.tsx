import { useQuery } from "@tanstack/react-query";

type Report = {
  rows: {label:string;orders:number;boxes:number;byFlavor:number[];netCents:number}[];
  goal:number;planned:number[];timestamp:string
};

export default function FirstRelease() {
  const {data,isError} = useQuery<Report>({
    queryKey:["founder","first-release"],
    refetchInterval:30000, retry:false, gcTime:0,
    queryFn:async ({signal})=>{
      const r=await fetch("/api/admin/command-center/first-release",{credentials:"include",cache:"no-store",signal});
      if(!r.ok)throw Error("Unavailable");
      const report=await r.json();
      if(!report?.rows?.length)throw Error("Incomplete");
      return report;
    }
  });
  if(isError)return <p role="alert">Paid orders unavailable. Verify Shopify access and refund details before relying on totals.</p>;
  if(!data)return <p>Checking First Release orders…</p>;
  const total=data.rows[0];
  return <section className="rounded-2xl border p-5 space-y-3">
    <h2 className="font-semibold text-xl">First Release · Paid orders since Dec 31, 2026</h2>
    <p>{total.boxes.toLocaleString()} / {data.goal.toLocaleString()} boxes toward the 90% goal · {data.planned.reduce((a,b)=>a+b,0).toLocaleString()} planned</p>
    <progress className="w-full" aria-label="Paid box goal" value={total.boxes} max={data.goal}/>
    <div className="overflow-x-auto"><table className="w-full text-right text-sm whitespace-nowrap">
      <thead><tr>{["Group","Orders","Boxes","Berry / 750","Watermelon / 750","Soursop / 690","Net products"].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
      <tbody>{data.rows.map(r=><tr key={r.label} className="border-t"><th className="p-2">{r.label}</th>
        {[r.orders,r.boxes,...r.byFlavor].map((n,i)=><td key={i} className="p-2">{n}</td>)}
        <td>{(r.netCents/100).toLocaleString("en-US",{style:"currency",currency:"USD"})}</td></tr>)}</tbody>
    </table></div>
    <p className="text-xs">Checked {new Date(data.timestamp).toLocaleString()} · Refreshes every 30 seconds while visible. Investor orders require the AFORCE-INVESTOR tag. Excludes tax and shipping.</p>
  </section>;
}
