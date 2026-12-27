/** Texts of the public menu in the visitor's language. What the restaurant writes stays as they wrote it (or as they translated it). */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { allowed } from "@/lib/consent";
import { lsKey } from "@/lib/tenant";
import type { Brand } from "@/lib/brand";
import { isLang, LANG_LOCALE, LANGS, type Lang } from "./langs";

type Row = readonly [es: string, en: string, pt: string, fr: string, de: string, it: string];
const T = {
  menu: ["Carta", "Menu", "Cardápio", "Carte", "Speisekarte", "Menù"],
  featured: ["Destacados", "Featured", "Destaques", "À la une", "Empfehlungen", "In evidenza"],
  combos: ["Combos", "Combos", "Combos", "Formules", "Menüs", "Combo"],
  location: ["Ubicación", "Location", "Localização", "Adresse", "Standort", "Dove siamo"],
  myOrder: ["Mi pedido", "My order", "Meu pedido", "Ma commande", "Bestellung", "Ordine"],
  order: ["Pedir", "Order", "Pedir", "Commander", "Bestellen", "Ordina"],
  orderWa: ["Pedir por WhatsApp", "Order on WhatsApp", "Pedir pelo WhatsApp", "Commander par WhatsApp", "Über WhatsApp bestellen", "Ordina su WhatsApp"],
  seeMenu: ["Ver la carta", "See the menu", "Ver o cardápio", "Voir la carte", "Zur Speisekarte", "Vedi il menù"],
  themeBrand: ["Tema de la marca", "Brand theme", "Tema da marca", "Thème de la marque", "Markendesign", "Tema del marchio"],
  themeDark: ["Tema oscuro", "Dark theme", "Tema escuro", "Thème sombre", "Dunkles Design", "Tema scuro"],
  themeLight: ["Tema claro", "Light theme", "Tema claro", "Thème clair", "Helles Design", "Tema chiaro"],
  mute: ["Silenciar sonidos", "Mute sounds", "Silenciar sons", "Couper le son", "Ton aus", "Disattiva suoni"],
  unmute: ["Activar sonidos", "Turn sounds on", "Ativar sons", "Activer le son", "Ton an", "Attiva suoni"],
  language: ["Idioma", "Language", "Idioma", "Langue", "Sprache", "Lingua"],
  search: ["Busca un plato o un ingrediente…", "Search a dish or an ingredient…", "Busque um prato ou ingrediente…", "Cherchez un plat ou un ingrédient…", "Gericht oder Zutat suchen…", "Cerca un piatto o un ingrediente…"],
  categories: ["Categorías", "Categories", "Categorias", "Catégories", "Kategorien", "Categorie"],
  sort: ["Ordenar", "Sort", "Ordenar", "Trier", "Sortieren", "Ordina"],
  sortNone: ["Orden de la carta", "Menu order", "Ordem do cardápio", "Ordre de la carte", "Wie auf der Karte", "Ordine del menù"],
  sortLow: ["Precio: menor a mayor", "Price: low to high", "Preço: menor para maior", "Prix croissant", "Preis aufsteigend", "Prezzo crescente"],
  sortHigh: ["Precio: mayor a menor", "Price: high to low", "Preço: maior para menor", "Prix décroissant", "Preis absteigend", "Prezzo decrescente"],
  closingIn: ["Cerramos en {n} min", "We close in {n} min", "Fechamos em {n} min", "Fermeture dans {n} min", "Wir schließen in {n} Min.", "Chiudiamo tra {n} min"],
  askWa: ["Pregúntanos por WhatsApp", "Ask us on WhatsApp", "Fale conosco no WhatsApp", "Écrivez-nous sur WhatsApp", "Frag uns per WhatsApp", "Scrivici su WhatsApp"],
  noResults: ["No encontramos ese plato. Prueba con otra palabra.", "We couldn't find that dish. Try another word.", "Não encontramos esse prato. Tente outra palavra.", "Plat introuvable. Essayez un autre mot.", "Nichts gefunden. Versuche ein anderes Wort.", "Piatto non trovato. Prova un'altra parola."],
  dishes: ["{n} platos", "{n} dishes", "{n} pratos", "{n} plats", "{n} Gerichte", "{n} piatti"],
  dish: ["1 plato", "1 dish", "1 prato", "1 plat", "1 Gericht", "1 piatto"],
  open: ["Ver menú →", "Open →", "Abrir →", "Ouvrir →", "Öffnen →", "Apri →"],
  close: ["Cerrar", "Close", "Fechar", "Fermer", "Schließen", "Chiudi"],
  soldOut: ["Agotado", "Sold out", "Esgotado", "Épuisé", "Ausverkauft", "Esaurito"],
  from: ["desde", "from", "a partir de", "dès", "ab", "da"],
  add: ["Agregar", "Add", "Adicionar", "Ajouter", "Hinzufügen", "Aggiungi"],
  required: ["obligatorio", "required", "obrigatório", "obligatoire", "Pflicht", "obbligatorio"],
  optional: ["opcional", "optional", "opcional", "facultatif", "optional", "facoltativo"],
  upTo: ["hasta {n}", "up to {n}", "até {n}", "jusqu'à {n}", "bis zu {n}", "fino a {n}"],
  pickN: ["elige {n}", "choose {n}", "escolha {n}", "choisissez-en {n}", "{n} wählen", "scegline {n}"],
  missing: ["Elige «{g}» para continuar.", "Choose “{g}” to continue.", "Escolha “{g}” para continuar.", "Choisissez « {g} » pour continuer.", "Bitte „{g}“ wählen.", "Scegli «{g}» per continuare."],
  kitchenNote: ["Nota para la cocina", "Note for the kitchen", "Observação para a cozinha", "Note pour la cuisine", "Hinweis an die Küche", "Nota per la cucina"],
  notePh: ["Ej: sin cebolla, poco picante…", "E.g. no onion, mild…", "Ex: sem cebola, pouca pimenta…", "Ex. : sans oignon, peu épicé…", "z. B. ohne Zwiebeln, mild…", "Es: senza cipolla, poco piccante…"],
  pickOpen: ["¿No sabes qué pedir?", "Not sure what to order?", "Não sabe o que pedir?", "Vous hésitez ?", "Noch unentschlossen?", "Non sai cosa ordinare?"],
  pickPh: ["Algo ligero, para compartir, con pollo…", "Something light, to share, with chicken…", "Algo leve, para dividir, com frango…", "Quelque chose de léger, à partager, au poulet…", "Etwas Leichtes, zum Teilen, mit Hähnchen…", "Qualcosa di leggero, da condividere, con pollo…"],
  pickGo: ["Recomiéndame", "Suggest", "Recomende", "Conseillez-moi", "Empfehlen", "Consigliami"],
  pickNone: ["No encontramos algo así en la carta. Prueba con otras palabras.", "Nothing like that on the menu. Try other words.", "Não encontramos algo assim no cardápio. Tente outras palavras.", "Rien de tel sur la carte. Essayez d'autres mots.", "So etwas steht nicht auf der Karte. Versuch es mit anderen Worten.", "Non c'è nulla di simile nel menù. Prova con altre parole."],
  pickBad: ["No pudimos recomendarte ahora. Mira la carta aquí abajo.", "We can't suggest anything right now. See the menu below.", "Não podemos recomendar agora. Veja o cardápio abaixo.", "Impossible de vous conseiller pour l'instant. La carte est ci-dessous.", "Gerade ist keine Empfehlung möglich. Die Karte findest du unten.", "Ora non possiamo consigliarti. Il menù è qui sotto."],
  pickAllergy: ["Sugerencia automática. Si tienes alergias, confírmalo con el restaurante.", "Automatic suggestion. If you have allergies, check with the restaurant.", "Sugestão automática. Se tiver alergias, confirme com o restaurante.", "Suggestion automatique. En cas d'allergie, vérifiez auprès du restaurant.", "Automatischer Vorschlag. Bei Allergien bitte im Restaurant nachfragen.", "Suggerimento automatico. In caso di allergie, chiedi al ristorante."],
  yourChoice: ["Tu elección", "Your choice", "Sua escolha", "Votre choix", "Deine Auswahl", "La tua scelta"],
  added: ["{x} agregado", "{x} added", "{x} adicionado", "{x} ajouté", "{x} hinzugefügt", "{x} aggiunto"],
  less: ["Menos", "Less", "Menos", "Moins", "Weniger", "Meno"], more: ["Más", "More", "Mais", "Plus", "Mehr", "Più"],
  view3d: ["Ver en 3D", "View in 3D", "Ver em 3D", "Voir en 3D", "In 3D ansehen", "Vedi in 3D"],
  viewAr: ["Ponlo en tu mesa", "Place it on your table", "Coloque na sua mesa", "Posez-le sur votre table", "Auf deinen Tisch stellen", "Mettilo sul tuo tavolo"],
  arHint: ["Arrastra para girarlo.", "Drag to spin it.", "Arraste para girar.", "Faites glisser pour le tourner.", "Zum Drehen ziehen.", "Trascina per ruotarlo."],
  arPhone: ["Abre esta carta en tu celular para verlo sobre tu mesa.", "Open this menu on your phone to see it on your table.", "Abra este cardápio no celular para ver na sua mesa.", "Ouvrez cette carte sur votre téléphone pour le voir sur votre table.", "Öffne die Karte auf dem Handy, um es auf deinem Tisch zu sehen.", "Apri il menù sul telefono per vederlo sul tuo tavolo."],
  loading3d: ["Cargando el plato en 3D…", "Loading the 3D dish…", "Carregando o prato em 3D…", "Chargement du plat en 3D…", "3D-Gericht wird geladen…", "Caricamento del piatto in 3D…"],
  failed3d: ["No se pudo cargar el plato en 3D.", "The 3D dish could not be loaded.", "Não foi possível carregar o prato em 3D.", "Impossible de charger le plat en 3D.", "Das 3D-Gericht konnte nicht geladen werden.", "Impossibile caricare il piatto in 3D."],
  arEyebrow: ["Míralo antes de pedir", "See it before you order", "Veja antes de pedir", "Voyez avant de commander", "Erst sehen, dann bestellen", "Guardalo prima di ordinare"],
  arTitle: ["Nuestros platos en 3D", "Our dishes in 3D", "Nossos pratos em 3D", "Nos plats en 3D", "Unsere Gerichte in 3D", "I nostri piatti in 3D"],
  empty: ["Tu carrito está vacío. Agrega algo rico de la carta.", "Your cart is empty. Add something tasty from the menu.", "Seu carrinho está vazio. Adicione algo gostoso.", "Votre panier est vide. Ajoutez quelque chose de bon.", "Dein Warenkorb ist leer. Such dir etwas Leckeres aus.", "Il carrello è vuoto. Aggiungi qualcosa di buono."],
  yourOrder: ["Tu pedido ({n})", "Your order ({n})", "Seu pedido ({n})", "Votre commande ({n})", "Deine Bestellung ({n})", "Il tuo ordine ({n})"],
  details: ["Tus datos", "Your details", "Seus dados", "Vos coordonnées", "Deine Angaben", "I tuoi dati"],
  back: ["Volver", "Back", "Voltar", "Retour", "Zurück", "Indietro"], remove: ["Quitar", "Remove", "Remover", "Retirer", "Entfernen", "Rimuovi"],
  suggest: ["¿Lo acompañas con algo?", "Something to go with it?", "Que tal algo para acompanhar?", "Un petit plus avec ça ?", "Noch etwas dazu?", "Lo accompagni con qualcosa?"],
  tip: ["Propina voluntaria", "Optional tip", "Gorjeta opcional", "Pourboire facultatif", "Freiwilliges Trinkgeld", "Mancia facoltativa"],
  tipFor: ["para el equipo de {x}", "for the {x} team", "para a equipe de {x}", "pour l'équipe de {x}", "für das Team von {x}", "per il team di {x}"],
  tipNo: ["No, gracias", "No, thanks", "Não, obrigado", "Non, merci", "Nein, danke", "No, grazie"], tipOther: ["Otro valor", "Other amount", "Outro valor", "Autre montant", "Anderer Betrag", "Altro importo"],
  tipAsk: ["¿Cuánto quieres dejar?", "How much would you like to leave?", "Quanto quer deixar?", "Combien souhaitez-vous laisser ?", "Wie viel möchtest du geben?", "Quanto vuoi lasciare?"],
  max: ["Máximo {x}.", "Maximum {x}.", "Máximo {x}.", "Maximum {x}.", "Höchstens {x}.", "Massimo {x}."],
  name: ["Nombre", "Name", "Nome", "Nom", "Name", "Nome"], phone: ["Celular", "Mobile phone", "Celular", "Téléphone portable", "Handynummer", "Cellulare"],
  delivery: ["Entrega", "How would you like it?", "Entrega", "Service", "Wie möchtest du es?", "Consegna"],
  table: ["Mesa", "Table", "Mesa", "Sur place", "Am Tisch", "Al tavolo"], home: ["Domicilio", "Delivery", "Entrega", "Livraison", "Lieferung", "A domicilio"], pickup: ["Recoger", "Pickup", "Retirar", "À emporter", "Abholung", "Ritiro"],
  tableNo: ["Número de mesa", "Table number", "Número da mesa", "Numéro de table", "Tischnummer", "Numero del tavolo"],
  address: ["Dirección y barrio", "Address and area", "Endereço e bairro", "Adresse", "Adresse", "Indirizzo"], addressPh: ["Calle, número, barrio, referencia", "Street, number, reference", "Rua, número, bairro, referência", "Rue, numéro, étage", "Straße, Hausnummer, Etage", "Via, numero, riferimento"],
  payment: ["Forma de pago", "Payment method", "Forma de pagamento", "Moyen de paiement", "Zahlungsart", "Metodo di pagamento"],
  payHint: ["El restaurante te envía los datos de pago por WhatsApp.", "The restaurant will send you the payment details on WhatsApp.", "O restaurante envia os dados de pagamento pelo WhatsApp.", "Le restaurant vous envoie les informations de paiement par WhatsApp.", "Das Restaurant sendet dir die Zahlungsdaten per WhatsApp.", "Il ristorante ti invia i dati di pagamento su WhatsApp."],
  cashWith: ["¿Con cuánto pagas?", "How much will you pay with?", "Troco para quanto?", "Avec combien payez-vous ?", "Mit wie viel zahlst du?", "Con quanto paghi?"],
  notes: ["Notas del pedido", "Order notes", "Observações do pedido", "Notes", "Hinweise", "Note dell'ordine"], branch: ["Sede", "Location", "Unidade", "Établissement", "Filiale", "Sede"], branchPick: ["Elige la sede", "Choose a location", "Escolha a unidade", "Choisissez l'établissement", "Filiale wählen", "Scegli la sede"],
  agree1: ["Autorizo el ", "I authorize the ", "Autorizo o ", "J'autorise le ", "Ich stimme der ", "Autorizzo il "], agree2: ["tratamiento de mis datos", "processing of my data", "tratamento dos meus dados", "traitement de mes données", "Verarbeitung meiner Daten", "trattamento dei miei dati"],
  agree3: [" para atender este pedido y acepto los ", " for this order and accept the ", " para atender este pedido e aceito os ", " pour cette commande et j'accepte les ", " für diese Bestellung zu und akzeptiere die ", " per questo ordine e accetto i "], agree4: ["términos y condiciones", "terms and conditions", "termos e condições", "conditions générales", "Geschäftsbedingungen", "termini e condizioni"],
  agreeErr: ["Marca la casilla para enviar el pedido", "Tick the box to send the order", "Marque a caixa para enviar o pedido", "Cochez la case pour envoyer la commande", "Bitte das Kästchen ankreuzen", "Spunta la casella per inviare l'ordine"],
  subtotal: ["Subtotal", "Subtotal", "Subtotal", "Sous-total", "Zwischensumme", "Subtotale"], total: ["Total", "Total", "Total", "Total", "Gesamt", "Totale"],
  deliveryFee: ["El valor del domicilio se confirma por WhatsApp.", "The delivery fee is confirmed on WhatsApp.", "A taxa de entrega é confirmada pelo WhatsApp.", "Les frais de livraison sont confirmés par WhatsApp.", "Die Lieferkosten werden per WhatsApp bestätigt.", "Il costo della consegna si conferma su WhatsApp."],
  next: ["Continuar con mis datos", "Continue", "Continuar", "Continuer", "Weiter", "Continua"], send: ["Enviar pedido por WhatsApp", "Send order on WhatsApp", "Enviar pedido pelo WhatsApp", "Envoyer par WhatsApp", "Per WhatsApp senden", "Invia l'ordine su WhatsApp"], sending: ["Registrando pedido…", "Saving your order…", "Registrando pedido…", "Enregistrement…", "Wird gespeichert…", "Registrazione…"],
  sendErr: ["No pudimos registrar el pedido. Revisa tu conexión e inténtalo de nuevo.", "We couldn't save your order. Check your connection and try again.", "Não conseguimos registrar o pedido. Verifique sua conexão e tente de novo.", "Impossible d'enregistrer la commande. Vérifiez votre connexion et réessayez.", "Die Bestellung konnte nicht gespeichert werden. Prüfe deine Verbindung.", "Non è stato possibile registrare l'ordine. Controlla la connessione e riprova."],
  errName: ["Escribe tu nombre", "Write your name", "Escreva seu nome", "Écrivez votre nom", "Bitte Namen angeben", "Scrivi il tuo nome"], errPhone: ["Escribe un celular válido", "Write a valid phone number", "Escreva um celular válido", "Numéro non valide", "Bitte gültige Nummer angeben", "Scrivi un numero valido"], errAddress: ["Escribe la dirección de entrega", "Write the delivery address", "Escreva o endereço de entrega", "Écrivez l'adresse de livraison", "Bitte Lieferadresse angeben", "Scrivi l'indirizzo"], errTable: ["Escribe el número de mesa", "Write your table number", "Escreva o número da mesa", "Écrivez le numéro de table", "Bitte Tischnummer angeben", "Scrivi il numero del tavolo"],
  sentTitle: ["Pedido #{x} registrado", "Order #{x} saved", "Pedido #{x} registrado", "Commande n° {x} enregistrée", "Bestellung #{x} gespeichert", "Ordine #{x} registrato"], sentText: ["El restaurante ya lo recibió. Envía también el mensaje de WhatsApp para que lo confirme más rápido.", "The restaurant already has it. Send the WhatsApp message too, so they confirm it faster.", "O restaurante já recebeu. Envie também a mensagem no WhatsApp para confirmar mais rápido.", "Le restaurant l'a déjà reçue. Envoyez aussi le message WhatsApp pour une confirmation plus rapide.", "Das Restaurant hat sie schon. Sende auch die WhatsApp-Nachricht, dann geht die Bestätigung schneller.", "Il ristorante l'ha già ricevuto. Invia anche il messaggio su WhatsApp per una conferma più rapida."], openWa: ["Abrir WhatsApp", "Open WhatsApp", "Abrir WhatsApp", "Ouvrir WhatsApp", "WhatsApp öffnen", "Apri WhatsApp"], sentDone: ["Ya lo envié", "I've sent it", "Já enviei", "C'est envoyé", "Schon gesendet", "Già inviato"],
  st0: ["Recibido", "Received", "Recebido", "Reçue", "Erhalten", "Ricevuto"], st1: ["En preparación", "Being prepared", "Em preparo", "En préparation", "In Zubereitung", "In preparazione"], st2: ["Listo", "Ready", "Pronto", "Prête", "Fertig", "Pronto"], st3: ["Entregado", "Delivered", "Entregue", "Livrée", "Geliefert", "Consegnato"], stBye: ["¡Gracias por tu pedido! Que lo disfrutes.", "Thanks for your order! Enjoy it.", "Obrigado pelo pedido! Bom apetite.", "Merci pour votre commande ! Bon appétit.", "Danke für deine Bestellung! Guten Appetit.", "Grazie per il tuo ordine! Buon appetito."], stKeep: ["Este aviso queda abajo hasta que tu pedido se entregue.", "This notice stays below until your order is delivered.", "Este aviso fica abaixo até o pedido ser entregue.", "Cet avis reste en bas jusqu'à la livraison de la commande.", "Dieser Hinweis bleibt unten, bis die Bestellung geliefert ist.", "Questo avviso resta in basso fino alla consegna dell'ordine."], stMine: ["Mi pedido", "My order", "Meu pedido", "Ma commande", "Meine Bestellung", "Il mio ordine"], stSee: ["Ver", "View", "Ver", "Voir", "Ansehen", "Vedi"], stOff: ["Cancelado", "Cancelled", "Cancelado", "Annulée", "Storniert", "Annullato"], st2d: ["En camino", "On its way", "A caminho", "En route", "Unterwegs", "In arrivo"], stX: ["Este pedido fue cancelado. Escríbele al restaurante si tienes dudas.", "This order was cancelled. Message the restaurant if you have questions.", "Este pedido foi cancelado. Fale com o restaurante em caso de dúvidas.", "Cette commande a été annulée. Écrivez au restaurant en cas de question.", "Diese Bestellung wurde storniert. Bei Fragen schreibe dem Restaurant.", "Questo ordine è stato annullato. Scrivi al ristorante per dubbi."], follow: ["Sigue tu pedido", "Track your order", "Acompanhe seu pedido", "Suivre ma commande", "Bestellung verfolgen", "Segui il tuo ordine"],
  addressT: ["Dirección", "Address", "Endereço", "Adresse", "Adresse", "Indirizzo"], hoursT: ["Horario", "Opening hours", "Horário", "Horaires", "Öffnungszeiten", "Orari"], directions: ["Cómo llegar", "Directions", "Como chegar", "Itinéraire", "Route", "Indicazioni"],
  viewOrder: ["Ver pedido ({n})", "View order ({n})", "Ver pedido ({n})", "Voir la commande ({n})", "Bestellung ({n})", "Vedi ordine ({n})"], cookies: ["Configurar cookies", "Cookie settings", "Configurar cookies", "Gérer les cookies", "Cookie-Einstellungen", "Impostazioni cookie"],
  ckText: ["Guardamos en tu navegador lo necesario para tu pedido. Con tu permiso, también tus preferencias y tus datos para la próxima vez.", "We store what your order needs in your browser. With your permission, also your preferences and details for next time.", "Guardamos no navegador o necessário para o pedido. Com sua permissão, também suas preferências e dados para a próxima vez.", "Nous gardons dans votre navigateur le nécessaire pour la commande. Avec votre accord, aussi vos préférences et coordonnées.", "Wir speichern im Browser, was die Bestellung braucht. Mit deiner Erlaubnis auch Einstellungen und Angaben fürs nächste Mal.", "Salviamo nel browser il necessario per l'ordine. Con il tuo permesso, anche preferenze e dati per la prossima volta."], ckPolicy: ["Política de cookies", "Cookie policy", "Política de cookies", "Politique de cookies", "Cookie-Richtlinie", "Informativa sui cookie"], ckSet: ["Configurar", "Settings", "Configurar", "Choisir", "Auswählen", "Imposta"], ckNeed: ["Solo necesarias", "Only necessary", "Só necessárias", "Nécessaires seulement", "Nur notwendige", "Solo necessari"], ckAll: ["Aceptar todas", "Accept all", "Aceitar todas", "Tout accepter", "Alle akzeptieren", "Accetta tutti"], ckSave: ["Guardar selección", "Save selection", "Salvar seleção", "Enregistrer", "Auswahl speichern", "Salva selezione"], ckAlways: ["Siempre activas", "Always on", "Sempre ativas", "Toujours actifs", "Immer aktiv", "Sempre attivi"],
  footNote: ["El domicilio se confirma por WhatsApp", "Delivery is confirmed on WhatsApp", "A entrega é confirmada pelo WhatsApp", "La livraison est confirmée par WhatsApp", "Lieferung wird per WhatsApp bestätigt", "La consegna si conferma su WhatsApp"], madeWith: ["Menú digital hecho con", "Digital menu made with", "Cardápio digital feito com", "Menu digital créé avec", "Digitale Speisekarte mit", "Menù digitale creato con"], rights: ["Todos los derechos reservados.", "All rights reserved.", "Todos os direitos reservados.", "Tous droits réservés.", "Alle Rechte vorbehalten.", "Tutti i diritti riservati."],
  demoNote: ["Demo de MenuYApp: restaurante y platos inventados.", "MenuYApp demo: made-up restaurant and dishes.", "Demo do MenuYApp: restaurante e pratos fictícios.", "Démo MenuYApp : restaurant et plats fictifs.", "MenuYApp-Demo: Restaurant und Gerichte sind erfunden.", "Demo di MenuYApp: ristorante e piatti inventati."], demoCta: ["Crear el mío", "Create mine", "Criar o meu", "Créer le mien", "Meine erstellen", "Crea il mio"],
  pay_Efectivo: ["Efectivo", "Cash", "Dinheiro", "Espèces", "Bargeld", "Contanti"], pay_Tarjeta: ["Tarjeta", "Card", "Cartão", "Carte", "Karte", "Carta"], pay_Transferencia: ["Transferencia", "Bank transfer", "Transferência", "Virement", "Überweisung", "Bonifico"],
  "payAfter": ["Al enviar el pedido verás aquí los datos para pagar.", "You'll see how to pay here after sending your order.", "Ao enviar o pedido, você verá aqui os dados para pagar.", "Vous verrez ici comment payer après l'envoi de la commande.", "Nach dem Senden siehst du hier, wie du bezahlst.", "Dopo l'invio vedrai qui come pagare."],
  "payTitle": ["Paga con {x}", "Pay with {x}", "Pague com {x}", "Payer avec {x}", "Mit {x} bezahlen", "Paga con {x}"],
  "payOk": ["Pago recibido", "Payment received", "Pagamento recebido", "Paiement reçu", "Zahlung erhalten", "Pagamento ricevuto"],
  "payGo": ["Pagar ahora", "Pay now", "Pagar agora", "Payer maintenant", "Jetzt bezahlen", "Paga ora"],
  "payCopy": ["Copiar", "Copy", "Copiar", "Copier", "Kopieren", "Copia"],
  "payCopied": ["Copiado", "Copied", "Copiado", "Copié", "Kopiert", "Copiato"],
  "paySaveQr": ["Guardar QR", "Save QR", "Salvar QR", "Enregistrer le QR", "QR speichern", "Salva QR"],
  "payLink": ["Escribe este valor al pagar y luego envía el comprobante.", "Enter this amount when paying, then send the receipt.", "Digite este valor ao pagar e depois envie o comprovante.", "Saisissez ce montant, puis envoyez le justificatif.", "Gib diesen Betrag ein und sende danach den Beleg.", "Inserisci questo importo e poi invia la ricevuta."],
  "payProof": ["Enviar comprobante", "Send receipt", "Enviar comprovante", "Envoyer le justificatif", "Beleg senden", "Invia ricevuta"],
  "payWompi": ["El pago se confirma solo. No tienes que enviar comprobante.", "Your payment is confirmed automatically. No receipt needed.", "O pagamento é confirmado sozinho. Não precisa enviar comprovante.", "Le paiement est confirmé automatiquement, sans justificatif.", "Die Zahlung wird automatisch bestätigt, kein Beleg nötig.", "Il pagamento si conferma da solo, senza ricevuta."],
  "pf_bank": ["Banco", "Bank", "Banco", "Banque", "Bank", "Banca"],
  "pf_type": ["Tipo de cuenta", "Account type", "Tipo de conta", "Type de compte", "Kontoart", "Tipo di conto"],
  "pf_number": ["Número", "Number", "Número", "Numéro", "Nummer", "Numero"],
  "pf_key": ["Llave", "Key", "Chave", "Clé", "Schlüssel", "Chiave"],
  "pf_holder": ["Titular", "Account holder", "Titular", "Titulaire", "Inhaber", "Intestatario"],
  "pf_doc": ["Cédula o NIT", "Holder's ID", "Documento", "Pièce d'identité", "Ausweis-Nr.", "Documento"],
  "pay_Pago en línea": ["Tarjeta o PSE en línea", "Card or PSE online", "Cartão ou PSE on-line", "Carte ou PSE en ligne", "Karte oder PSE online", "Carta o PSE online"],
  "pay_Bonos de comida": ["Bonos de comida", "Meal vouchers", "Vale-refeição", "Titres-repas", "Essensgutscheine", "Buoni pasto"],
} as const satisfies Record<string, Row>;
export type UiKey = keyof typeof T;
export function ui(lang: Lang, k: UiKey, v: Record<string, string | number> = {}): string {
  return (T[k] as Row)[LANGS.indexOf(lang)]!.replace(/\{(\w+)\}/g, (all, x: string) => (x in v ? String(v[x]) : all));
}
/** Payment names shown to the customer; the order keeps the original one. */
export const payName = (lang: Lang, p: string) => { const r = (T as Record<string, Row>)[`pay_${p}`]; return r ? r[LANGS.indexOf(lang)]! : p; };

/** "Lunes a domingo · 11:00 a. m. – 9:00 p. m." in the visitor's language. */
export function hoursText(b: Pick<Brand, "days" | "open" | "close">, lang: Lang): { days: string; time: string; all: string } {
  const loc = LANG_LOCALE[lang], day = (n: number) => new Intl.DateTimeFormat(loc, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + n)));
  const s = [...b.days].sort((a, c) => a - c), cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const every = { es: "Todos los días", en: "Every day", pt: "Todos os dias", fr: "Tous les jours", de: "Täglich", it: "Tutti i giorni" }[lang];
  const run = s.length > 2 && s.at(-1)! - s[0]! === s.length - 1;
  const days = s.length === 7 ? every : run ? `${cap(day(s[0]!))} – ${day(s.at(-1)!)}` : cap(new Intl.ListFormat(loc).format(s.map(day)));
  const hour = (t: string) => { const [h = 0, m = 0] = t.split(":").map(Number); return new Intl.DateTimeFormat(loc, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1, h, m))).replace(/\u202f|\u00a0/g, " "); };
  const time = `${hour(b.open)} – ${hour(b.close)}`;
  return { days, time, all: `${days} · ${time}` };
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: UiKey, v?: Record<string, string | number>) => string };
const LangCtx = createContext<Ctx>({ lang: "es", setLang: () => {}, t: (k, v) => ui("es", k, v) });
export const useLang = () => useContext(LangCtx);
export function LangProvider({ initial, children }: { initial: string; children: ReactNode }) {
  const [lang, set] = useState<Lang>(isLang(initial) ? initial : "es");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("lang");
    let saved: string | null = null;
    try { saved = localStorage.getItem(lsKey("lang")); } catch { /* ignore */ }
    const next = isLang(q) ? q : isLang(saved) ? saved : null;
    if (next) set(next);
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const value = useMemo<Ctx>(() => ({
    lang, t: (k, v) => ui(lang, k, v),
    setLang: (l) => { set(l); if (allowed("prefs")) try { localStorage.setItem(lsKey("lang"), l); } catch { /* ignore */ } },
  }), [lang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}
