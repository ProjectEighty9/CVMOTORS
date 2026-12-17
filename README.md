# CV Motors Ltd website

A one-page static site: `index.html`, `css/styles.css`, `js/main.js` and `images/logo.jpg`.
There is no build step. It can be hosted anywhere that serves files, including GitHub Pages
(Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`).

## Check before it goes live

- **Phone number.** The site uses 07360 517778. The YouTube video descriptions give 07761 994318. Confirm which is right.
- **WhatsApp.** The "WhatsApp us" buttons and the contact form send a WhatsApp message to 07360 517778. Confirm that number is on WhatsApp.
- **Address.** The video descriptions say "Yard 1, Portland Lodge". Add "Yard 1" if it helps people find the garage.
- **Opening hours** are placeholders. Edit the table with `id="hours"` in `index.html`. The "open now" lines at the top of the page read the `data-sales` and `data-workshop` times on each row (24-hour, empty means closed).
- **Company number and registered office** in the footer. A Ltd company's website must show these.
- **Finance.** "Finance can be arranged" is a credit promotion. The business needs FCA authorisation, or to be an appointed representative of a broker, and should state its FCA status in the footer.
- **Claims taken from the YouTube descriptions:** serviced and inspected before sale, new MOT, 3 months' warranty extendable to 6, 12 or 18 months, nationwide delivery, card, transfer or cash payments. Confirm these apply to every car.
- **Workshop copy.** Check the list of services and the line about quoting before starting work.
- **Prices and mileage** aren't shown, because the videos don't state them. To add a price, put `<p class="car__price">£8,995</p>` at the start of that car's `car__foot`.
- **Privacy notice.** The site loads Google Fonts, YouTube thumbnails and videos, and a Google map. A short privacy notice is good practice.
- **Logo.** `images/logo.jpg` is only 160 × 160. A larger PNG or SVG of the logo will look sharper.

## Adding or removing cars

Each car is one `<li class="car">` block in `index.html`. To add one, copy a block and change:

- `data-video`: the YouTube video id (the part after `watch?v=`), plus the same id in the two thumbnail URLs and the "Watch on YouTube" link
- `data-gearbox` (`manual` or `automatic`), `data-seats` (a number) and `data-body` (`small`, `suv` or `mpv`), which drive the filter buttons
- the plate, name, description, specs, and the `data-enquire` text that fills in the contact form

Delete a car's block when it sells. The filter buttons count the cars automatically.
