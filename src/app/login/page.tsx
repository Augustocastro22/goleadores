import Link from "next/link";
import { login } from "@/lib/actions/auth";
import { INSTAGRAM_URL } from "@/lib/redes";
import Card from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import BotonGoogle from "@/components/BotonGoogle";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; aviso?: string; next?: string }>;
}) {
  const { error, aviso, next } = await searchParams;
  const vieneDeInvitacion = next?.startsWith("/unirse/");
  const vieneDeDesafio = next?.startsWith("/desafiar/");
  const vieneDeRival = next?.startsWith("/rival/");

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <span className="text-4xl">⚽</span>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Goleadores</h1>
        <p className="text-sm text-zinc-500">
          {vieneDeInvitacion
            ? "Entrá con tu cuenta para sumarte al grupo"
            : vieneDeRival
              ? "Entrá para confirmar el partido"
            : vieneDeDesafio
              ? "Entrá con tu cuenta para mandar el desafío"
              : "Entrá para ver partidos y estadísticas"}
        </p>
      </div>

      <Card className="w-full max-w-sm p-6">
        {aviso && (
          <p className="mb-4 rounded-xl border border-primary-500/30 bg-primary-500/15 px-3.5 py-3 text-sm font-medium text-primary-300">
            ✉️ {aviso}
          </p>
        )}
        {error && (
          <p className="mb-4 rounded-xl border border-danger-500/20 bg-danger-500/10 px-3.5 py-2.5 text-sm text-danger-400">
            {error}
          </p>
        )}
        <div className="mb-4">
          <BotonGoogle next={next} />
        </div>
        <form action={login} className="flex flex-col gap-4">
          {next && <input type="hidden" name="next" value={next} />}
          <Label>
            Email
            <Input type="email" name="email" required />
          </Label>
          <Label>
            Contraseña
            <Input type="password" name="password" required minLength={6} />
          </Label>
          <Button type="submit" className="mt-2 w-full">
            Entrar
          </Button>
        </form>
        <Link
          href="/recuperar"
          className="mt-3 block text-center text-sm text-zinc-500 hover:text-zinc-300"
        >
          ¿Olvidaste tu contraseña?
        </Link>
      </Card>

      <p className="mt-6 text-sm text-zinc-500">
        ¿No tenés cuenta?{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-semibold text-primary-400 hover:text-primary-300">
          Registrate
        </Link>
      </p>
      <p className="mt-3 flex gap-3 text-xs text-zinc-600">
        <Link href="/privacidad" className="hover:text-zinc-400">
          Política de privacidad
        </Link>
        <Link href="/contacto" className="hover:text-zinc-400">
          Contacto
        </Link>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">
          Instagram
        </a>
      </p>
    </div>
  );
}
