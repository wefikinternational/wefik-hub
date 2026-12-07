import { Loader2 } from "lucide-react"
import { buttonClasses, ButtonVariant, ButtonSize } from "@/components/ui/primitives"
import { cn } from "@/lib/utils"

/** Labelled button used across the app. `variant` defaults to the primary (accent) style. */
export const Button = ({ type = "button", form, loading = false, disabled = false, onClick, label, icon, className, variant = 'primary', size = 'md' }: { type?: "button" | "submit" | "reset", form?: string, loading?: boolean, disabled?: boolean, onClick?: () => void, label: string, icon?: any, className?: string, variant?: ButtonVariant, size?: ButtonSize }) => {
    return (
        <button type={type} form={form} disabled={disabled || loading} onClick={onClick}
            className={cn(buttonClasses(variant, size), className, loading && "cursor-wait")}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>
                {icon}
            </>}
            {label}
        </button>
    )
}
