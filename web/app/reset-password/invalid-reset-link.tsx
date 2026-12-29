import Link from "next/link";

export function InvalidResetLink() {
    return (
        <div className="w-full max-w-sm space-y-4">
            <h1 className="text-xl font-semibold">Link inválido</h1>
            <p className="text-sm">Este link de redefinição é inválido, expirou ou já foi usado.</p>
            <p className="text-sm">
                <Link href="/forgot-password" className="font-medium text-brand-blue hover:underline">
                    Pedir um novo link
                </Link>
            </p>
        </div>
    );
}
