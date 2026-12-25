import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfigDemo } from './app/demo/app.config.demo';
import { Fiados } from './app/pages/fiados/fiados';
import { Vender } from './app/pages/vender/vender';

// A ventana completa muestra el aviso; dentro del portafolio, oculta las barras de desplazamiento.
if (window.self === window.top) document.getElementById('demo-aviso')?.removeAttribute('hidden');
else document.documentElement.classList.add('enmarcada');

// En la demo pública cada producto sale con su icono: las fotos son de las marcas.
Vender.prototype.obtenerCandidatasImagenProducto = () => [];
// Y no se envía nada a nadie.
Fiados.prototype['abrirWhatsApp'] = function (this: Fiados) {
  this['mostrarPopupExito']('La demo no envía mensajes de WhatsApp');
};

bootstrapApplication(App, appConfigDemo).catch((err) => console.error(err));
