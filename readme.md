# 📍 ParkPoint

> **Never lose your ride again.** A mobile-first, high-contrast web app that helps commuters and students pin their parked vehicle on large campuses and navigate back using live GPS tracking.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Leaflet](https://img.shields.io/badge/Leaflet.js-1.9.4-199900?style=flat-square&logo=leaflet&logoColor=white)

---

## ✨ Features

- **Interactive Campus Lot Mapping:** Powered by Leaflet.js & OpenStreetMap with pre-mapped campus parking zones (`Lot A`, `Lot B`, `Lot C`) and custom landmark tagging.
- **One-Tap GPS Pinning:** Captures high-accuracy latitude/longitude coordinates alongside GPS accuracy radius and timestamps in `localStorage`.
- **Live Turn-to-Walk Tracking:** Real-time `watchPosition` tracking draws a dynamic dashed route between your live position and your parked vehicle.
- **Haversine Distance & Compass Bearing:** Calculates exact geodesic distance in meters and cardinal direction (`N`, `NE`, `SW`, etc.) with a color-coded SVG progress ring (Red → Yellow → Green within 10m).
- **Zero-Backend & Privacy-First:** All location data stays strictly on the user's device—no accounts, servers, or external tracking.
- **Outdoor-Ready UI:** High-contrast navy (`#0a1628`) and safety-orange (`#FF6B2C`) palette designed for sunlight readability and one-handed mobile use.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Structure** | Semantic HTML5, Web App Manifest (PWA-ready) |
| **Styling** | Vanilla CSS3 (Custom Properties, CSS Grid/Flexbox, SVG animations) |
| **Logic** | Modular Vanilla JavaScript (ES6+ IIFE, Geolocation API, Web Storage API) |
| **Mapping** | [Leaflet.js v1.9.4](https://leafletjs.com/) + OpenStreetMap Tiles |

---

## 🚀 Getting Started

### Run Locally
Because browsers restrict the **Geolocation API** to secure contexts (`HTTPS` or `localhost`), serve the files through a local development server rather than opening `index.html` directly via `file://`:

```bash
# Clone the repository
git clone [https://github.com/](https://github.com/)<your-username>/parkpoint.git
cd parkpoint

# Start a local server (pick any one)
npx serve .
# OR using Python
python -m http.server 8000