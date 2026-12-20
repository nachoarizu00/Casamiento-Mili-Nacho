// Todo lo que cambia entre invitaciones vive acá. Editá solo este archivo.
export const config = {
  couple: { a: 'Mili', b: 'Nacho' },
  intro: '¡Te queremos invitar a festejar con nosotros!',
  dateISO: '2027-02-13T17:30:00-03:00',
  dateLabel: '13 · 02 · 2027',

  venue: {
    name: 'Santa Lucía Eventos',
    place: 'Open Door, Buenos Aires',
    mapsUrl:
      'https://www.google.com/maps/search/?api=1&query=Santa+Luc%C3%ADa+Eventos+Open+Door+Buenos+Aires',
  },

  agenda: [
    { time: '17:30', title: 'Ceremonia' },
    { time: '19:00', title: 'Recepción y cena' },
    { time: '21:00', title: 'Fiesta' },
  ],

  rsvp: {
    endpoint: 'https://script.google.com/macros/s/AKfycbx_GP-rlgcKu45fal4CWhiM9UcyVKZL4Bak58Xmp6-zuHBL4LFVEs6SdFeYgC3ImJ771w/exec',
  },

  // Pantalla que se abre después de enviar la confirmación. {nombre} = nombre de pila.
  thanks: {
    image: '/confirmado.webp', // TODO: subir la foto a /public con este nombre
    yes: {
      title: '¡Qué bueno que venís, {nombre}!',
      body: 'Te esperamos el 13 de febrero en Santa Lucía :)',
      sign: 'Mili y Nacho',
    },
    no: {
      title: '¡Te vamos a extrañar, {nombre}!',
      body: 'Gracias por completar el formulario. Ya vamos a tener oportunidad para festejar en otro momento ;)',
    },
  },

  gifts: {
    note: 'El mejor regalo es que puedan venir y estar con nosotros.\nSi además quisieran ayudarnos con nuestras próximas aventuras, como nuestra luna de miel, pueden elegir algo específico de la lista de regalos, ¡o usar directamente nuestros datos!',
    boton: 'Ir a lista de regalos',
    intro: 'Nuestro mejor regalo es compartir este día con ustedes. Si además quieren regalarnos algo, los invitamos a ser parte de nuestra luna de miel por Italia.',
    usdToArs: 1630, // 1 USD = 1630 pesos. Se puede actualizar acá en cualquier momento.
    accounts: [
      { label: 'Cuenta en pesos', moneda: 'ARS', banco: 'Banco Galicia', tipo: 'Caja de ahorro en pesos', alias: 'nachoymili.pesos', cbu: '0070327530004087292111' },
      { label: 'Cuenta en dólares', moneda: 'USD', banco: 'Banco Galicia', tipo: 'Caja de ahorro en dólares', alias: 'nachoymili.USD', cbu: '0070327531004037475118' },
    ],
  },

  songs: {
    note: 'Contamos con vos para armar la playlist de la noche.\nSumá una canción acá.\nTodo vale. Bueno, casi todo.',
    url: 'https://open.spotify.com/playlist/6frb4yQTp98ypOtdxbRgne?si=uCGrmGZJRTmFDVDvutgneA&utm_source=copy-link&pi=GmqetB-dREK0g',
  },
};
