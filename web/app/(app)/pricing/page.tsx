import { redirect } from "next/navigation";

/** Margin rules moved from global/category parameters to each listing's own sheet. */
export default function PricingPage() {
    redirect("/listing-sheets");
}
