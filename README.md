# VORTEX

A modular, 3D-printable battle top with a ripcord launcher.

### [Open VORTEX Studio →](https://davidbirkas.github.io/Vortex/)

Pick a blade or turn any 3D model into one, choose your kit, and get the print files, the shopping list and a step-by-step assembly guide. It runs in the browser (Chrome or Edge) and can set up the prints in PreForm.

![The VORTEX parts: blades, weight rings and tips](renders/lineup.png)

## In this repository

| Folder | What's in it |
|---|---|
| `scad/` | The OpenSCAD designs |
| `stl/`, `forms/` | Ready-to-print STLs and PreForm print files |
| `web/studio/` | The website |
| `relay/` | Cloudflare Worker that downloads finished Meshy models for the website and hands kits to PreForm |
| `tools/`, `checks/` | Export, conversion and PreForm scripts; fit and interference checks |
| `docs/` | [Technical reference](docs/technical-reference.md), assembly guide, design history |

To run the website locally: `python3 web/tools/dev_server.py`, then open http://localhost:8765.

## Licence

Code under [MIT](LICENSE), designs under [CC BY 4.0](LICENSE-DESIGNS.md). VORTEX is not affiliated with Beyblade or Takara Tomy. Formlabs, PreForm and the material names are trademarks of Formlabs.
