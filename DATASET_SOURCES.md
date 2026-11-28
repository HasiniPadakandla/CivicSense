# Dataset sources and permitted use

- **Nava Nagar** is fictional. The code supplies the neighborhood, 28 synthetic issue records and four zones. The bundled GeoJSON street layout is schematic and has no external basemap content.
- **Photo fixtures** are generated demonstration images of a fictional street and a repair. They are used for walkthroughs and tests. They are excluded from classifier training and benchmark metrics.
- **Civic classifier training source** is the CC BY 4.0 Urban Civic Issues Image Dataset by Yash Maske, Shubhankar Jakate, Chandrakant Thakare and Sakshi Lokhande. CivicSense selects a small subset, strips metadata, resizes photos and groups similar images before splitting. The local manifest records the original archive entry and license. [QR4Change dataset, version 2](https://doi.org/10.17632/zndzygc3p3.2)
- **Sentence encoder** is a downloaded multilingual MiniLM model used only for local text embeddings. [Model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)

The runtime accepts only locally uploaded images or bundled fixtures. Put additional third-party training resources in the ignored local dataset directory and record their source and license in the manifest.
