import { Loader2 } from "lucide-react"

export const Button = ({ type = "button", form, loading = false, disabled = false, onClick, label, icon, className, ...props }: { type?: "button" | "submit" | "reset", form?: string, loading?: boolean, disabled?: boolean, onClick?: () => void, label: string, icon?: any, className?: string, }) => {
    return (
        <button type={type} form={form} disabled={disabled || loading} onClick={onClick}
            className={`flex items-center justify-center cursor-pointer gap-2 bg-brand-600 hover:bg-brand-700 text-sm font-semibold px-4 py-2 rounded-md transition-colors ${className} ${loading ? "cursor-not-allowed" : ""}`}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>
                {icon}
            </>}
            {label}
        </button>
    )
}