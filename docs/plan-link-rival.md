# Plan: link para el rival

Estado: **publicado** (escrito el 2026-12-25; las 5 etapas hechas y publicadas el 2026-12-29). Continúa
[plan-desafios.md](plan-desafios.md): lo que ahí está decidido sigue valiendo
salvo lo que se cambia acá. Antes de programar, leer las guías de
`node_modules/next/dist/docs/` que correspondan (ver AGENTS.md).

## Idea

Que los grupos que ya usan la app traigan a los grupos contra los que juegan.
El admin carga el partido como siempre, con el nombre del rival a mano, y le
manda un link. El rival lo abre sin cuenta, ve el partido, lo acepta con su
grupo (o lo crea ahí) y se queda con el historial entre los dos, incluidos los
partidos que ya habían jugado.

Hoy el link de desafío está al revés: se manda para que el otro complete fecha
y lugar y desafíe al que lo mandó.

### Punto de partida (producción, 2026-12-25)

Puede haber grupos de prueba en la cuenta.

| Dato | Cantidad |
|---|---|
| Grupos | 37 |
| Grupos con algún partido jugado | 7 |
| Partidos jugados contra un rival escrito a mano | 25, de 6 grupos |
| Grupos que repitieron rival | 2 |
| Desafíos creados | 1 (cancelado) |

Dos consecuencias para el diseño:

- El link tiene que servir también **antes de jugar** y con un rival nuevo. Si
  solo ofreciera historial, hoy les serviría a 2 grupos.
- El rival que entra tiene que terminar con algo hecho (partido cargado,
  historial, revancha), para no sumar otro grupo vacío.

## Cómo funciona

Ejemplo: Martes FC juega el jueves contra "Los Halcones", y ya les había
cargado 3 partidos.

1. Martes FC crea el partido como siempre. El partido existe desde ese momento
   y se convoca normalmente.
2. Aparece **"Mandáselo a Los Halcones"**. Antes de compartir, el admin ve los
   partidos viejos con ese nombre, ya marcados, y puede sacar o sumar otros.
3. El rival abre el link: "Martes FC los desafía. Jueves 21 h, Green Park".
4. Toca **Aceptar**. Si no tiene cuenta o grupo, los crea y vuelve al mismo
   link. Le pone a su grupo "Los Perros".
5. El partido del jueves queda en los dos grupos. En Martes FC pasa a decir "vs
   Los Perros", con su escudo.
6. A Los Perros les aparece: "Martes FC tiene 3 partidos anotados contra
   ustedes, como Los Halcones. ¿Fueron ustedes?". Responden uno por uno.
7. Los confirmados quedan en el historial de los dos. Los demás siguen en
   Martes FC como "Los Halcones".
8. Después de jugar, ofrecemos la revancha.

## Decisiones tomadas

- **Lo que une a los grupos es el link, no el nombre.** El nombre escrito a mano
  es una etiqueta del que lo escribió. Una vez aceptado, vale el nombre que el
  otro le puso a su grupo.
- **El partido no depende del rival.** Si nunca aceptan, queda como un partido
  común contra un rival escrito a mano.
- **Un solo link por partido.** Antes de jugar invita; con el resultado cargado,
  muestra el resultado y el historial.
- **Los partidos viejos tienen doble control:** el que manda elige cuáles
  incluir y el que recibe confirma uno por uno. Nadie hereda partidos de otros
  grupos que hayan usado el mismo nombre.
- **Si el link se reenvía**, lo toma el primer admin que acepta y deja de servir
  para el resto. Al que lo mandó le avisa qué grupo aceptó.
- **La segunda vez no hace falta link:** se elige al rival de una lista y les
  llega la notificación.
- **Nunca se muestran jugadores del otro grupo**, ni en el link ni después: solo
  nombre, escudo, fecha, hora, lugar y marcador.
- **Cualquiera de los dos admins puede desvincular** un partido viejo.

## Decisiones de detalle

Salieron al bajar la idea a detalle. Confirmadas el 2026-12-25.

1. **Un partido viejo con otro resultado** ("fuimos nosotros, pero salió 4 a 4")
   queda **sin verificar** directamente, y cada grupo conserva su versión. No
   usa la contrapropuesta con aceptación a los 3 días de los desafíos: podría
   cambiar sola el marcador de un partido de hace meses. Cualquiera de los dos
   puede tocar "Tenían razón" y tomar la versión del otro.
2. **Los partidos ya jugados no crean un partido en el grupo del rival**, solo
   van al historial. Si quieren sus goles y su asistencia, tienen "Cargar
   quiénes jugaron". Crearlos solos les llenaría la app de partidos incompletos.
3. **Si el rival se baja después de aceptar**, el partido del que invitó no se
   borra: vuelve a ser contra un rival escrito a mano, con su convocatoria. Hoy
   cancelar un desafío borra los dos partidos.
4. **Proponer otra fecha al aceptar:** queda aceptado, con la fecha original
   vigente hasta que el otro responda. Esa primera propuesta **no se acepta
   sola** a los 3 días, porque viene de un grupo que quizás no conocen.
5. **Rechazar desde el link:** no hay botón. Si no quieren, no aceptan. Sí se
   puede rechazar una invitación que llegó por notificación.

## Por qué se lo mandaría el que carga el partido

"Así entran más grupos" nos sirve a nosotros, no al admin. Cada pedido tiene que
decirle qué gana **él**, en el momento en que le importa:

| Momento | Qué le ofrecemos | Texto |
|---|---|---|
| Creó el partido | Saber si el rival va | "Mandáselo a Los Halcones. Te avisamos cuando confirmen" |
| Se acerca la fecha | Que no se caiga | "Los Halcones todavía no confirmaron" |
| Cargó el resultado y ganó | Mostrarlo | "Ganaron 5 a 3. Que les llegue" |
| Cargó el resultado y no ganó | Otra oportunidad | "Pediles la revancha" |
| Mira el historial | Que valga para los dos | "4 partidos sin verificar. Que los confirmen" |

**Cómo se muestra**

- **Al guardar el resultado** se abre una hoja para mandarlo por WhatsApp, con el
  mensaje y el link ya escritos (la imagen con el resultado es la vista previa). Es el momento más fuerte.
  Va una sola vez por partido y se cierra con un toque.
- **En el partido** queda una tarjeta con el estado: sin mandar, enviado, o
  confirmado con el escudo del rival. Que diga "todavía no confirmaron" es lo que
  hace volver a mandarlo.
- **El mensaje lo escribe la app** como si fuera del admin: "Jueves 21 h en Green
  Park. ¿Nos confirmás acá?". No puede sonar a publicidad.

**Lo que gana cuando aceptan**

- El rival pasa de una inicial a su escudo, también en las imágenes para compartir.
- El resultado queda **verificado**, a la vista en el partido y en el historial.
- El grupo suma una insignia por los rivales que trajo (1, 3, 5 y 10).

**Límites, para que no canse**

- Un solo recordatorio por partido: al día siguiente de cargar el resultado, y solo
  si no lo mandó.
- "No mandar" lo saca para ese partido. Si lo toca dos veces contra el mismo rival,
  no se lo ofrecemos más para ese rival.
- Nunca frena la carga del partido ni la del resultado.

## Casos

| Caso | Qué pasa |
|---|---|
| Aceptó un grupo que no era | "No son ellos": se borra el partido de ese grupo, el tuyo vuelve al nombre a mano y se genera un link nuevo |
| El rival ya había cargado ese mismo partido por su lado | Al aceptar o confirmar, si tiene uno contra un rival a mano el mismo día, se ofrece "Es este que ya tenemos" y se vinculan los dos en vez de duplicarlo |
| El que abre el link juega en un grupo pero no es admin | Ve el partido y un botón para pasarle el link a su admin |
| Es admin de varios grupos | Elige con cuál acepta |
| Es del mismo grupo que lo mandó | Ve la vista previa y "Este es el link para el rival" |
| Cambió la fecha mientras lo miraba | No se acepta: avisa que el partido cambió y muestra los datos nuevos |
| Se canceló o se borró el partido | El link lo dice y no deja aceptar |
| Pasó la fecha y no hay resultado | Se puede aceptar: el partido queda en los dos y el resultado sigue el flujo de los desafíos |
| Partido "entre ellos" | No tiene link |
| Confirmaron un partido viejo por error | Cualquiera lo desvincula. El que lo cargó recupera el nombre original; si el otro ya había cargado sus goles, le queda como partido común |
| Se elimina uno de los grupos | Se anulan sus links abiertos. Los partidos vinculados quedan en el otro grupo con el último nombre, como hoy |
| El rival ya está vinculado y aparecen más partidos viejos | Desde el historial contra ese rival, "Sumar partidos viejos" manda una confirmación nueva |

## Base de datos

Migraciones `0050`, `0051`, `0053` y `0054`. Las corre el usuario: primero en test,
después en prod, antes del deploy.

### Hecho en la etapa 2 (0050)

- **`partidos.codigo_rival`**: cada partido tiene su código desde que existe, sin
  crear nada al compartir (el menú de compartir del iPhone solo se abre justo
  después del toque).
- **`desafios.vinculado`**: el partido ya estaba jugado cuando se unió.
- **`invitaciones_rival`**, una fila por partido: enviada (y desde dónde),
  descartada, abierta, aceptada (por quién, con qué grupo y si era nuevo), el
  desafío, y los nombres escritos a mano para volver atrás.

| Función | Qué hace |
|---|---|
| `registrar_envio_rival`, `descartar_envio_rival` | "Mandar" y "No mandar" |
| `registrar_apertura_rival` | Abrieron el link. Solo service role |
| `aceptar_invitacion_rival` | Crea el desafío aceptado, vincula el partido del que invitó y crea (o vincula) el del rival |
| `desvincular_rival` | "No son ellos", o separar uno que ya estaba jugado. Cambia el código del link |
| `cancelar_desafio` | Ya no borra el partido que alguien había cargado por su cuenta |

- **Aceptar** bloquea la fila (`for update`), para que dos grupos no la tomen a la
  vez, y recibe la fecha, hora y lugar que se vieron.
- **Si el partido ya tenía resultado**, hay que confirmar el marcador y no se crea
  partido en el otro grupo. Con otro resultado, se guardan las dos versiones en
  `desafio_resultados` y queda `sin_verificar`.
- **Por qué no alcanza con `desafios`:** un desafío abierto tendría
  `grupo_desafiado_id` en null, que hoy significa "ese grupo ya no existe". El
  desafío se crea recién al aceptar y todo lo que ya existía sigue igual.

### Hecho en la etapa 3 (0051)

**`partidos_viejos_rival`**: solo lo que espera respuesta, o lo que ya dijeron que
no era de ellos. Va con un link (lo responde el grupo que lo acepte) o a un grupo
ya vinculado. Confirmar uno es aceptarlo con `aceptar_invitacion_rival`, así que
queda igual que el partido de un link y la fila se borra.

| Función | Qué hace |
|---|---|
| `elegir_partidos_viejos` | Los que van con el link de un partido |
| `proponer_partidos_viejos` | Suma más con un rival ya vinculado |
| `get_partidos_por_confirmar` | Los que espera un grupo, con el marcador desde su lado |
| `responder_partido_viejo` | Sí, sí con otro resultado, es este que ya tenemos, o no fuimos nosotros |
| `tomar_version_rival` | "Tenían razón" en uno sin verificar |
| `desvincular_rival` | Además, si separa el que lo había confirmado, no se le puede volver a mandar |

- Si el partido del link se separa o se cancela, los viejos sin responder vuelven a
  esperar a quien tome el link nuevo. Los ya confirmados quedan.
- El link muestra solo cuántos son y cómo salieron. Cuáles, recién al aceptar.

### Hecho en la etapa 4 (0053)

La `0052` es de las métricas de registro, no de esto.

- **`invitaciones_rival`**: `grupo_destino_id`, `invitada_en` y `rechazada_en`. Un grupo
  conocido es uno con un partido aceptado entre los dos.
- **`avisos_a_rivales`**: cada aviso mandado, para los límites (3 por día al mismo
  grupo, 20 en total). Va aparte porque la invitación se borra con el partido.
- **`propuestas_desafio`**: `codigo` es opcional; se agregan `rival_nombre` y
  `rival_grupo_id`.

| Función | Qué hace |
|---|---|
| `get_rivales_conocidos` | Los grupos con los que ya jugaron, y cómo los tenían escritos |
| `invitar_grupo_rival`, `retirar_invitacion_rival` | Avisarles directo, o "No son ellos" antes de que respondan |
| `get_invitaciones_recibidas`, `rechazar_invitacion_rival` | Lo que espera respuesta de un grupo, y "No podemos" |

- La invitación se responde en la misma pantalla del link (`/rival/[codigo]`). Mientras
  espera, ese link solo sirve para el grupo avisado (lo cuida un trigger).
- Un partido **ya jugado** contra un grupo conocido no usa esto: va a confirmar como
  los partidos viejos (0051).
- Si el partido cambia de rival, se retira la invitación. Si cambia la fecha, el lugar,
  se cancela o se carga el resultado, se les avisa.
- La propuesta de un jugador queda aprobada cuando el admin crea el partido.
- Se sacaron de la app el link de desafío del grupo y el formulario para pegarlo.
  `/desafiar/[codigo]` sigue andando, pero ya no se puede renovar el código.

### Hecho en la etapa 5 (0054)

- **`invitaciones_rival.recordada_en`**: el recordatorio sale una sola vez por partido.
- **`partidos.cargado_de_vinculo`**: el partido se creó con "Cargar quiénes jugaron".

| Función | Qué hace |
|---|---|
| `cargar_quienes_jugaron` | Crea el partido del que lo confirmó, con sus jugadores y goles. No se vota ni se avisa |
| `get_rivales_sumados` | Cuántos rivales sumó el grupo, para la insignia (1, 3, 5 y 10) |

- **La insignia** está en Estadísticas, al pie de "Contra cada rival". Cuenta los grupos que
  aceptaron un partido mandado por este, sean nuevos en la app o no, si fue lo primero
  que los unió.
- **El recordatorio** lo manda el cron de la mañana al que cargó el partido: el resultado
  se cargó ayer, se jugó hace 4 días o menos y no lo mandó ni dijo "No mandar". Uno solo
  por grupo y por día.
- **Resumen de temporada:** uno cargado con "Cargar quiénes jugaron" después de que salió
  no lo cambia. Los partidos comunes cargados tarde siguen contando, como hoy.
- **Al separar** un partido ya cargado, le queda al grupo como partido común.

### Permisos

- Los admins leen las invitaciones y los vínculos de su grupo, y los que esperan
  su respuesta. Las escrituras, solo por las funciones.
- `proteger_partido_de_desafio` ya impide que se cambie `desafio_id` desde la
  API. No hay que tocarlo.

## Pantallas

### El link: `/rival/[codigo]`

Pública: va en `NO_AUTH_REQUIRED_PATHS` (`src/lib/supabase/middleware.ts`). Lee
con la service role y solo con el código exacto, como `getGrupoDeDesafio`.

- **Antes de jugar:** escudo y nombre del que invita, fecha, hora, lugar, "Aceptar"
  y "Proponer otra fecha". Si hay partidos viejos: "Ya jugaron 3 veces: ustedes
  ganaron 1", siempre desde el lado del que lo abre.
- **Con resultado:** el marcador, el historial y "Sumen su grupo y quédense con el
  historial".
- **Sin cuenta:** "Aceptar" lleva a registrarse y vuelve al link. El `next` ya
  funciona en el registro, el mail de confirmación y Google.
- **Sin grupo:** se crea ahí mismo, con el nombre a mano ya puesto y editable.
  `crearGrupo` hoy siempre manda a `/admin?tab=grupo`: tiene que aceptar un
  `next` interno (`rutaInterna`).
- **Al terminar:** confirmar los partidos viejos y, después, invitar a los
  jugadores. Lo de los viejos se puede saltear y queda en "Para responder".

**Vista previa de WhatsApp:** imagen y texto propios, "Martes FC los desafía" o el
resultado. WhatsApp guarda la vista previa de cada dirección, así que al compartir
el resultado se agrega un parámetro a la URL. `opengraph-image` no recibe los
parámetros, de modo que la imagen se declara en `generateMetadata`.

### En la app

- **Crear partido:** en el campo "Rival" se sugieren los grupos con los que ya
  jugaron y los nombres ya usados. Al elegir un grupo, se le avisa directo.
- **Partido contra otro equipo:** tarjeta "Mandáselo a X" para los admins, con el
  estado (sin mandar, enviado, aceptado). Al cargar el resultado, cambia a
  "Mandales el resultado".
- **Estadísticas:** el historial incluye a los rivales escritos a mano, agrupados
  por nombre sin mayúsculas, acentos ni espacios. Los que se repiten van primero
  y el resto detrás de "Ver todos". Al tocar uno se ven los partidos y, para los
  admins, "Invitarlos" o "Sumar partidos viejos". Quedan afuera los partidos
  entre ellos (`tiposDePartidos`).
- **Desafíos:** en "Para responder" entran las invitaciones y los partidos viejos
  por confirmar. "Desafiar a un grupo" pasa a ser "Armar un partido", que abre el
  alta. Se saca el link de desafío del grupo.
- **Partido vinculado sin cargar:** en el historial, "Cargar quiénes jugaron".
- **Revancha:** después del resultado, abre el alta con el rival ya elegido.

### Jugadores que no son admin

Siguen proponiendo, ahora con el nombre del rival a mano o elegido de la lista. Al
aprobar, el admin va al alta con los datos ya puestos (hoy ya acepta fecha y hora
por la URL), convoca, y le queda el link para mandar. La propuesta se marca
aprobada al crear el partido.

### Links viejos

`/desafiar/[codigo]` sigue funcionando para los que ya se mandaron, y los desafíos
pendientes se responden igual. Solo se deja de ofrecer.

## Avisos

| Evento | A quién |
|---|---|
| Aceptaron tu link ("Los Perros aceptaron el partido del jueves. Los tenías como Los Halcones") | Admins del que invitó |
| Te invitaron a un partido (grupo conocido) | Admins del invitado |
| Rechazaron la invitación | Admins del que invitó |
| Cambió la fecha o el lugar con la invitación sin responder (grupo conocido) | Admins del invitado |
| Respondieron los partidos viejos | Admins del que los mandó, un solo aviso con el resumen |
| Hay partidos viejos nuevos para confirmar | Admins del otro |
| Se bajaron del partido | Admins y convocados del que invitó |
| "No son ellos" | Admins del grupo que había aceptado |
| Desvincularon un partido | Admins del otro |

Una vez aceptado, los avisos de suspender, reprogramar y resultado son los de hoy.

## Lo que hay que cuidar

- **Un partido con `desafio_id` se comporta distinto:** no se edita ni se borra, y
  sus goles se limitan al marcador. Pasa a valer para partidos que ya existían.
  Revisar `partidos.ts`, `admin.ts`, `sugerencias.ts` y la página del partido.
- **Desafíos sin partido propio:** el rival tiene vinculados con `partido_id` null.
  `DesafioCard` y los avisos ya lo contemplan; probar el resto.
- **"Tenían razón"** puede dejar más goles de jugadores que el marcador. Ya existe
  el aviso para corregirlos (`goles-por-corregir.ts`), que además frena la carga
  de otros partidos: conviene avisarlo antes de confirmar.
- **Correcciones de goles pendientes** de un partido que se vincula: descartarlas
  si cambiaban el marcador.
- **Resumen de temporada:** los vinculados no crean partidos en el rival, así que
  no cambian un resumen ya publicado. Si cargan quiénes jugaron uno viejo, el
  resumen tiene que quedar como salió.

## Cómo medimos si funciona

En `/metricas`: partidos en los que se ofreció mandarlo, links mandados (y desde qué
momento: al crear, al cargar el resultado o desde el historial), abiertos, aceptados, grupos creados desde un link y,
de esos, cuántos jugaron un partido. **El último es el que importa.** "Abierto" se
cuenta desde el navegador, porque WhatsApp también visita el link para armar la
vista previa.

## Etapas

Se hacen todas antes de commitear.

1. ✅ **Historial contra rivales escritos a mano** en Estadísticas y en el partido. No
   necesita la migración.
2. ✅ **Link y aceptación:** migración, `/rival/[codigo]`, crear el grupo sin perder el
   link, vista previa, avisos, "No son ellos" y el cambio en cancelar. Incluye los
   pedidos para mandarlo: la tarjeta del partido y la hoja al cargar el resultado.
3. ✅ **Partidos viejos:** elegirlos, confirmarlos, sin verificar, "Tenían razón" y
   desvincular.
4. ✅ **Rivales conocidos:** sugerencias en el alta, invitación por notificación,
   revancha, propuestas de jugadores y la pantalla de Desafíos.
5. ✅ **Métricas, insignia, recordatorio y "Cargar quiénes jugaron".**

La lógica que no necesita la base (agrupar rivales, dar vuelta el historial, qué
puede hacer cada uno) va en `src/lib/`, con tests como `desafios.test.ts`. El
recorrido completo se prueba en el proyecto de test con dos grupos, empezando sin
cuenta.

## Afuera por ahora

- Ranking o torneos entre grupos: todavía hay pocos.
- Buscador de grupos: sigue valiendo lo decidido en los desafíos.
- Por qué 30 grupos no tienen ningún partido jugado: es otro tema, para mirar
  aparte.
