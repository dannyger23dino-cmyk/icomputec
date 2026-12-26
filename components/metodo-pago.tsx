import { METODOS, type MetodoPago } from "@/lib/db";
import { cn } from "@/lib/utils";

/** Botones visibles con todos los métodos de pago del taller. */
export default function SelectorMetodo({
  valor,
  onChange,
  prefijoId,
}: {
  valor: MetodoPago;
  onChange: (metodo: MetodoPago) => void;
  prefijoId?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Método de pago" className="flex flex-wrap gap-1.5">
      {METODOS.map((m) => {
        const activo = m.valor === valor;
        return (
          <button
            key={m.valor}
            type="button"
            role="radio"
            aria-checked={activo}
            id={prefijoId ? `${prefijoId}-${m.valor}` : undefined}
            onClick={() => onChange(m.valor)}
            className={cn(
              "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
              activo
                ? "border-teal-600 bg-teal-600 text-white"
                : "border-input bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {m.etiqueta}
          </button>
        );
      })}
    </div>
  );
}
