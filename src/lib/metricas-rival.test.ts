import { describe, expect, it } from "vitest";
import { medirLinks, type InvitacionMedida, type PartidoMedido } from "./metricas-rival";

const inv = (partido_id: string, extra: Partial<InvitacionMedida> = {}): InvitacionMedida => ({
  partido_id,
  created_at: "2026-12-01T15:00:00Z",
  enviada_en: null,
  origen: null,
  abierta_en: null,
  aceptada_en: null,
  aceptada_por_grupo_id: null,
  grupo_nuevo: false,
  viejo: false,
  invitada_en: null,
  recordada_en: null,
  ...extra,
});
const partido = (id: string, extra: Partial<PartidoMedido> = {}): PartidoMedido => ({
  id,
  grupo_id: "martes",
  created_at: "2026-12-02T15:00:00Z",
  jugado: false,
  desafio_id: null,
  contraOtro: true,
  ...extra,
});
const DESDE = "2026-12-16";

describe("medirLinks", () => {
  it("sin invitaciones no cuenta nada", () => {
    const m = medirLinks([], [partido("a")], DESDE);
    expect(m.desde).toBeNull();
    expect(m.partidos).toEqual({ reciente: 0, total: 0 });
  });

  it("los partidos que se podían mandar: contra otro equipo y desde que existe el link", () => {
    const m = medirLinks(
      [inv("a"), inv("vinculado")],
      [
        partido("a"),
        partido("reciente", { created_at: "2026-12-20T15:00:00Z" }),
        partido("de antes", { created_at: "2026-11-20T15:00:00Z" }),
        partido("entre ellos", { contraOtro: false }),
        partido("vinculado", { desafio_id: "d" }),
        partido("el del rival", { desafio_id: "d", grupo_id: "perros" }),
      ],
      DESDE
    );
    expect(m.desde).toBe("2026-12-01");
    expect(m.partidos).toEqual({ reciente: 1, total: 3 });
  });

  it("mandados por momento, abiertos y aceptados; los viejos y los avisos directos van aparte", () => {
    const m = medirLinks(
      [
        inv("a", {
          enviada_en: "2026-12-02T15:00:00Z",
          origen: "programar",
          abierta_en: "2026-12-03T15:00:00Z",
          aceptada_en: "2026-12-20T15:00:00Z",
        }),
        inv("b", { enviada_en: "2026-12-21T15:00:00Z", origen: "resultado" }),
        inv("c", { viejo: true, aceptada_en: "2026-12-20T16:00:00Z" }),
        inv("d", { invitada_en: "2026-12-22T15:00:00Z", aceptada_en: "2026-12-23T15:00:00Z" }),
      ],
      [],
      DESDE
    );
    expect(m.mandados).toEqual({ reciente: 1, total: 2 });
    expect(m.porOrigen.programar).toEqual({ reciente: 0, total: 1 });
    expect(m.porOrigen.resultado).toEqual({ reciente: 1, total: 1 });
    expect(m.abiertos).toEqual({ reciente: 0, total: 1 });
    expect(m.aceptados).toEqual({ reciente: 1, total: 1 });
    expect(m.viejosConfirmados.total).toBe(1);
    expect([m.avisosDirectos.total, m.avisosAceptados.total]).toEqual([1, 1]);
  });

  it("un grupo nuevo cuenta una vez, y jugó si tiene un partido jugado de cualquier tipo", () => {
    const nuevo = (id: string, grupo: string, dia: string) =>
      inv(id, { aceptada_en: `${dia}T15:00:00Z`, aceptada_por_grupo_id: grupo, grupo_nuevo: true });
    const m = medirLinks(
      [nuevo("a", "perros", "2026-12-20"), nuevo("b", "perros", "2026-12-05"), nuevo("c", "gatos", "2026-12-20")],
      [partido("x", { grupo_id: "perros", jugado: true, contraOtro: false }), partido("y", { grupo_id: "gatos" })],
      DESDE
    );
    expect(m.gruposNuevos).toEqual({ reciente: 1, total: 2 });
    expect(m.nuevosQueJugaron).toEqual({ reciente: 0, total: 1 });
  });

  it("un recordatorio sirvió si lo mandaron después", () => {
    const m = medirLinks(
      [
        inv("a", { recordada_en: "2026-12-20T13:00:00Z", enviada_en: "2026-12-20T14:00:00Z" }),
        inv("b", { recordada_en: "2026-12-20T13:00:00Z" }),
      ],
      [],
      DESDE
    );
    expect([m.recordatorios.total, m.recordatoriosQueSirvieron.total]).toEqual([2, 1]);
  });
});
