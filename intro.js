// E11: montar la intro de Claude Design sin interferir con la original.
function reproducirIntroNueva(repetir = false) {
  if (document.getElementById("intro-nueva")) return window.introTerminada;
  return new Promise(resolve => {
    let vista = false;
    try {
      vista = sessionStorage.getItem("loyal_intro_vista") === "1";
    } catch (_) {
      // La página sigue funcionando si el navegador bloquea el almacenamiento.
    }
    const directa = new URLSearchParams(location.search).has("pieza");
    if ((!repetir && (directa || vista)) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      resolve();
      return;
    }

    try { sessionStorage.setItem("loyal_intro_vista", "1"); } catch (_) {}
    const plantilla = document.getElementById("intro-nueva-marcado");
    const intro = plantilla.content.firstElementChild.cloneNode(true);
    plantilla.after(intro);
    const seguridad = setTimeout(terminar, 4000);
    let terminada = false;
    function terminar() {
      if (terminada) return;
      terminada = true;
      clearTimeout(seguridad);
      document.removeEventListener("pointerdown", terminar, true);
      intro.remove();
      resolve();
    }
    intro.addEventListener("animationend", evento => {
      if (evento.target === intro && evento.animationName === "iExit") terminar();
    });
    document.addEventListener("pointerdown", terminar, { capture: true, once: true });
    intro.hidden = false;
  });
}

if (INTRO !== "anterior") window.introTerminada = reproducirIntroNueva();
