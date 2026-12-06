
const ANCHO = 480;
const ALTO = 640;
const VELOCIDAD_JUGADOR = 360;
const VELOCIDAD_INICIAL = 180;
const AUMENTO_POR_NIVEL = 20;
const SEGUNDOS_ENTRE_OBJETOS = 0.8;
const PROBABILIDAD_METEORITO = 0.25;
const PROBABILIDAD_ESTRELLA_DORADA = 0.15;
const VIDAS_INICIALES = 3;
const CLAVE_GUARDADO = 'lluvia-de-estrellas:guardado';

const lienzo = document.getElementById('juego');
const pincel = lienzo.getContext('2d');
const teclas = new Set();
const preferencias = cargarPreferencias();
let estado = crearEstado(preferencias.record);
let anterior = null;
let pausado = true;
let partidaIniciada = false;
let sonidoActivado = preferencias.sonido;
let contextoAudio = null;
let audioInicializado = false;

function valoresIniciales() {
  return { record: 0, sonido: true };
}

function cargarPreferencias() {
  let contenido;

  try {
    contenido = window.localStorage.getItem(CLAVE_GUARDADO);
  } catch (error) {
    console.error('No se pudieron leer los datos guardados.', error);
    return valoresIniciales();
  }

  if (contenido === null) return valoresIniciales();

  let guardado;

  try {
    guardado = JSON.parse(contenido);
  } catch (error) {
    console.warn(
      'Los datos guardados están dañados; se usarán los valores iniciales.',
      error
    );
    return valoresIniciales();
  }

  if (
    guardado === null ||
    typeof guardado !== 'object' ||
    Array.isArray(guardado) ||
    Object.keys(guardado).length !== 2 ||
    !Object.prototype.hasOwnProperty.call(guardado, 'record') ||
    !Object.prototype.hasOwnProperty.call(guardado, 'sonido') ||
    !Number.isSafeInteger(guardado.record) ||
    guardado.record < 0 ||
    typeof guardado.sonido !== 'boolean'
  ) {
    return valoresIniciales();
  }

  return guardado;
}

function guardarPreferencias() {
  try {
    window.localStorage.setItem(
      CLAVE_GUARDADO,
      JSON.stringify({
        record: estado.record,
        sonido: sonidoActivado
      })
    );
  } catch (error) {
    console.error('No se pudieron guardar las preferencias.', error);
  }
}

function obtenerFase() {
  if (estado.terminado) return 'fin';
  if (!pausado) return 'jugando';
  return partidaIniciada ? 'pausa' : 'inicio';
}

function iniciarAudio() {
  if (audioInicializado) return;
  audioInicializado = true;

  if (typeof window.AudioContext !== 'function') {
    console.error('Este navegador no admite Web Audio.');
    return;
  }

  try {
    contextoAudio = new window.AudioContext();

    if (contextoAudio.state === 'suspended') {
      contextoAudio.resume().catch(function (error) {
        console.error('No se pudo activar el audio.', error);
      });
    }
  } catch (error) {
    console.error('No se pudo iniciar el audio.', error);
  }
}

function reproducirTono(frecuencia, duracion) {
  if (!sonidoActivado || contextoAudio === null) return;

  try {
    const oscilador = contextoAudio.createOscillator();
    const volumen = contextoAudio.createGain();
    const ahora = contextoAudio.currentTime;

    oscilador.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0.12, ahora);
    volumen.gain.exponentialRampToValueAtTime(0.001, ahora + duracion);
    oscilador.connect(volumen);
    volumen.connect(contextoAudio.destination);
    oscilador.start(ahora);
    oscilador.stop(ahora + duracion);
  } catch (error) {
    console.error('No se pudo reproducir el sonido.', error);
  }
}

function crearEstado(record) {
  return {
    jugador: {
      x: ANCHO / 2 - 30,
      y: ALTO - 40,
      ancho: 60,
      alto: 16
    },
    objetos: [],
    puntos: 0,
    vidas: VIDAS_INICIALES,
    record: record,
    espera: 0,
    terminado: false
  };
}

function velocidadDeCaida(puntos) {
  return VELOCIDAD_INICIAL +
    Math.floor(puntos / 5) * AUMENTO_POR_NIVEL;
}

function crearObjeto() {
  const azar = Math.random();
  let tipo = 'estrella';

  if (azar < PROBABILIDAD_METEORITO) {
    tipo = 'meteorito';
  } else if (
    azar < PROBABILIDAD_METEORITO +
    PROBABILIDAD_ESTRELLA_DORADA
  ) {
    tipo = 'estrella_dorada';
  }

  const lado = tipo === 'meteorito'
    ? 26
    : tipo === 'estrella_dorada' ? 22 : 18;

  return {
    x: Math.floor(Math.random() * (ANCHO - lado + 1)),
    y: -lado,
    ancho: lado,
    alto: lado,
    tipo: tipo
  };
}

function chocan(a, b) {
  return a.x < b.x + b.ancho &&
    b.x < a.x + a.ancho &&
    a.y < b.y + b.alto &&
    b.y < a.y + a.alto;
}

function actualizar(dt) {
  if (estado.terminado) return;

  const jugador = estado.jugador;

  if (teclas.has('izquierda')) {
    jugador.x -= VELOCIDAD_JUGADOR * dt;
  }

  if (teclas.has('derecha')) {
    jugador.x += VELOCIDAD_JUGADOR * dt;
  }

  jugador.x = Math.max(
    0,
    Math.min(ANCHO - jugador.ancho, jugador.x)
  );

  estado.espera += dt;

  if (estado.espera >= SEGUNDOS_ENTRE_OBJETOS) {
    estado.espera = 0;
    estado.objetos.push(crearObjeto());
  }

  const caida = velocidadDeCaida(estado.puntos) * dt;

  for (const objeto of [...estado.objetos]) {
    objeto.y += caida;

    if (chocan(objeto, jugador)) {
      estado.objetos.splice(
        estado.objetos.indexOf(objeto), 1
      );

      if (objeto.tipo === 'estrella') {
        estado.puntos += 1;
        reproducirTono(660, 0.12);
      } else if (objeto.tipo === 'estrella_dorada') {
        estado.puntos += 3;
        reproducirTono(880, 0.2);
      } else {
        estado.vidas -= 1;
        reproducirTono(180, 0.18);
      }

    } else if (objeto.y + objeto.alto > ALTO) {
      estado.objetos.splice(
        estado.objetos.indexOf(objeto), 1
      );

      if (
        objeto.tipo === 'estrella' ||
        objeto.tipo === 'estrella_dorada'
      ) {
        estado.vidas -= 1;
      }
    }
  }

  if (estado.vidas <= 0) {
    estado.terminado = true;
    if (estado.puntos > estado.record) {
      estado.record = estado.puntos;
      guardarPreferencias();
    }
    reproducirTono(220, 0.25);
  }
}

function texto(contenido, x, y, alineacion) {
  pincel.textAlign = alineacion;
  pincel.fillText(contenido, x, y);
}

function dibujar() {
  pincel.fillStyle = '#0f172a';
  pincel.fillRect(0, 0, ANCHO, ALTO);

  pincel.fillStyle = '#38bdf8';

  const j = estado.jugador;

  pincel.fillRect(
    j.x, j.y, j.ancho, j.alto
  );

  for (const objeto of estado.objetos) {

    if (objeto.tipo === 'meteorito') {
      pincel.fillStyle = '#ac06068f';

    } else if (objeto.tipo === 'estrella_dorada') {
      pincel.fillStyle = '#997009';

    } else {
      pincel.fillStyle = '#e2f107';
    }

    pincel.fillRect(
      objeto.x,
      objeto.y,
      objeto.ancho,
      objeto.alto
    );
  }

  pincel.fillStyle = '#e2e8f0';
  pincel.font = '20px system-ui, sans-serif';

  texto(
    'Puntos: ' + estado.puntos +
    '   Vidas: ' + estado.vidas +
    '   Récord: ' + estado.record,
    12, 30, 'left'
  );

  const fase = obtenerFase();
  const etiquetaFase = {
    inicio: 'Inicio',
    jugando: 'Jugando',
    pausa: 'Pausa',
    fin: 'Fin'
  };

  texto('Estado: ' + etiquetaFase[fase], 12, 58, 'left');

  const mensajes = fase === 'fin'
    ? [
        'Fin del juego',
        'Hiciste ' + estado.puntos + ' puntos',
        'Presioná R para jugar de nuevo'
      ]
    : fase === 'inicio'
      ? [
          'Inicio',
          'Hacé clic acá para jugar',
          'Flechas o A/D para moverte'
        ]
      : fase === 'pausa'
        ? [
            'Pausa',
            'Hacé clic acá para continuar',
            'Flechas o A/D para moverte'
          ]
        : [];

  mensajes.forEach(function (linea, i) {
    texto(
      linea,
      ANCHO / 2,
      ALTO / 2 - 30 + i * 32,
      'center'
    );
  });
}

function cuadro(ahora) {
  const dt = anterior === null
    ? 0
    : Math.min((ahora - anterior) / 1000, 0.1);

  anterior = ahora;

  if (!pausado) actualizar(dt);

  dibujar();

  requestAnimationFrame(cuadro);
}

const TECLAS = {
  ArrowLeft: 'izquierda',
  a: 'izquierda',
  A: 'izquierda',
  ArrowRight: 'derecha',
  d: 'derecha',
  D: 'derecha'
};

const acciones = document.createElement('div');
acciones.className = 'acciones-juego';
acciones.style.display = 'flex';
acciones.style.gap = '12px';
acciones.style.flexWrap = 'wrap';
acciones.style.justifyContent = 'center';

function estiloBoton(boton) {
  boton.style.minHeight = '44px';
  boton.style.padding = '8px 12px';
  boton.style.fontSize = '16px';
  boton.style.borderRadius = '8px';
  boton.style.border = '1px solid #64748b';
  boton.style.background = '#1e293b';
  boton.style.color = '#e2e8f0';
}

const botonSonido = document.createElement('button');
botonSonido.type = 'button';
botonSonido.addEventListener('click', function () {
  sonidoActivado = !sonidoActivado;
  actualizarBotonSonido();
  guardarPreferencias();
});
estiloBoton(botonSonido);

function actualizarBotonSonido() {
  botonSonido.textContent = sonidoActivado
    ? 'Sonido: activado'
    : 'Sonido: desactivado';
  botonSonido.setAttribute('aria-pressed', String(sonidoActivado));
}

const botonReiniciarDatos = document.createElement('button');
botonReiniciarDatos.type = 'button';
botonReiniciarDatos.textContent = 'Reiniciar datos';
botonReiniciarDatos.addEventListener('click', function () {
  try {
    window.localStorage.removeItem(CLAVE_GUARDADO);
  } catch (error) {
    console.error('No se pudieron reiniciar los datos guardados.', error);
  }

  estado.record = 0;
  sonidoActivado = true;
  actualizarBotonSonido();
});
estiloBoton(botonReiniciarDatos);

actualizarBotonSonido();
acciones.appendChild(botonSonido);
acciones.appendChild(botonReiniciarDatos);
lienzo.insertAdjacentElement('afterend', acciones);

document.addEventListener('pointerdown', iniciarAudio, { once: true });

window.addEventListener('keydown', function (evento) {
  if (TECLAS[evento.key]) {
    teclas.add(TECLAS[evento.key]);
    evento.preventDefault();
  }

  if (
    (evento.key === 'r' || evento.key === 'R') &&
    estado.terminado
  ) {
    estado = crearEstado(estado.record);
    partidaIniciada = true;
  }
});

window.addEventListener('keyup', function (evento) {
  if (TECLAS[evento.key]) {
    teclas.delete(TECLAS[evento.key]);
  }
});

window.addEventListener('blur', function () {
  pausado = true;
  teclas.clear();
});

lienzo.addEventListener('pointerdown', function () {
  pausado = false;
  partidaIniciada = true;
  lienzo.focus();
});

document.querySelectorAll('[data-direccion]').forEach(function (boton) {
  const direccion = boton.getAttribute('data-direccion');

  boton.addEventListener('pointerdown', function () {
    pausado = false;
    partidaIniciada = true;
    teclas.add(direccion);
  });

  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (tipo) {
    boton.addEventListener(tipo, function () {
      teclas.delete(direccion);
    });
  });
});

requestAnimationFrame(cuadro);
