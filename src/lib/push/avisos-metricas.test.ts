import { describe, expect, it } from "vitest";
import { plataformaDeEndpoint, resumenAvisos } from "./avisos-metricas";

describe("plataformaDeEndpoint", () => {
  it("reconoce iPhone, Chrome y Firefox por la dirección", () => {
    expect(plataformaDeEndpoint("https://web.push.apple.com/QAbc")).toBe("apple");
    expect(plataformaDeEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe("google");
    expect(plataformaDeEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe("mozilla");
    expect(plataformaDeEndpoint("https://wns2-bl2p.notify.windows.com/w/?token=abc")).toBe("otro");
    expect(plataformaDeEndpoint("no es una dirección")).toBe("otro");
  });
});

describe("resumenAvisos", () => {
  const subs = [
    { user_id: "a", endpoint: "https://web.push.apple.com/1" },
    { user_id: "a", endpoint: "https://fcm.googleapis.com/fcm/send/2" },
    { user_id: "b", endpoint: "https://fcm.googleapis.com/fcm/send/3" },
    { user_id: "b", endpoint: "https://fcm.googleapis.com/fcm/send/4" },
    { user_id: "z", endpoint: "https://web.push.apple.com/5" },
  ];

  it("cuenta a cada activo una vez, y en cada plataforma donde los tiene", () => {
    expect(resumenAvisos(subs, ["a", "b", "c"])).toEqual({
      activos: 3,
      conAvisos: 2,
      porPlataforma: { apple: 1, google: 2, mozilla: 0, otro: 0 },
      // "a" está en iPhone y en Chrome: por eso las plataformas suman 3 y no 2.
      enVarias: 1,
    });
  });

  it("los que no entraron no cuentan", () => {
    expect(resumenAvisos(subs, ["c"]).conAvisos).toBe(0);
  });
});
