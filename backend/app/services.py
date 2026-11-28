from io import BytesIO
from pathlib import Path
import re

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from .db import settings, uid
from .local_ml import classify, embedding, verify

MAX_IMAGE = 6 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 16_000_000
LOCAL_IMAGE = re.compile(r"[a-f0-9-]{36}\.jpg")


def image_bytes(upload: UploadFile):
    raw = upload.file.read(MAX_IMAGE + 1)
    if len(raw) > MAX_IMAGE:
        raise HTTPException(413, "Images must be 6 MB or smaller.")
    try:
        with Image.open(BytesIO(raw)) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"} or image.width * image.height > 16_000_000 or getattr(image, "is_animated", False):
                raise ValueError()
            clean = ImageOps.exif_transpose(image).convert("RGB")
            clean.thumbnail((1600, 1600))
            output = BytesIO()
            clean.save(output, "JPEG", quality=88)
            return output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Upload a valid still JPEG, PNG or WebP image under 16 megapixels.") from None


def store_image(blob):
    directory = settings.data_dir / "images"
    directory.mkdir(parents=True, exist_ok=True)
    path = uid() + ".jpg"
    (directory / path).write_bytes(blob)
    return path


def retrieve_image(path):
    if path in {"seed-before.jpg", "seed-after.jpg"}:
        file = Path(__file__).parent / "assets" / path
    elif LOCAL_IMAGE.fullmatch(path):
        file = settings.data_dir / "images" / path
    else:
        return None
    return file.read_bytes() if file.is_file() else None


def remove_image(path):
    if path and LOCAL_IMAGE.fullmatch(path):
        (settings.data_dir / "images" / path).unlink(missing_ok=True)


def infer(blob):
    result, message = classify(blob)
    return {"source": "local" if result else "manual", "result": result, "message": message}


def complaint(data):
    titles = {
        "en": ["Road damage", "Garbage accumulation", "Streetlight failure", "Water leakage", "Infrastructure issue"],
        "te": ["రహదారి నష్టం", "చెత్త పేరుకుపోవడం", "వీధి దీపం పనిచేయడం లేదు", "నీటి లీకేజీ", "మౌలిక సదుపాయాల సమస్య"],
        "hi": ["सड़क क्षति", "कचरे का जमाव", "स्ट्रीट लाइट खराब", "पानी का रिसाव", "बुनियादी ढाँचे की समस्या"],
    }
    from .model import WEIGHTS
    title = titles[data.language][list(WEIGHTS).index(data.category)]
    template = {
        "en": "{title}. Location: {landmark}. Observations from the resident: {description}. Please inspect and take appropriate action.",
        "te": "{title}. స్థలం: {landmark}. పౌరుడి వివరాలు: {description}. దయచేసి పరిశీలించి తగిన చర్య తీసుకోండి.",
        "hi": "{title}। स्थान: {landmark}। नागरिक का विवरण: {description}। कृपया निरीक्षण कर उचित कार्रवाई करें।",
    }[data.language]
    fallback_location = {"en": "See the selected pin", "te": "ఎంచుకున్న స్థానాన్ని చూడండి", "hi": "चुना गया स्थान देखें"}
    severity_labels = {
        "en": ["Low", "Medium", "High", "Critical"],
        "te": ["తక్కువ", "మధ్యస్థం", "అధికం", "అత్యవసరం"],
        "hi": ["कम", "मध्यम", "उच्च", "गंभीर"],
    }
    departments = {
        "en": ["Road maintenance", "Sanitation", "Street lighting", "Water services", "Public works"],
        "te": ["రహదారి నిర్వహణ", "పారిశుధ్యం", "వీధి దీపాలు", "నీటి సేవలు", "ప్రజా పనులు"],
        "hi": ["सड़क रखरखाव", "स्वच्छता", "सड़क प्रकाश", "जल सेवाएँ", "लोक निर्माण"],
    }
    levels = severity_labels["en"]
    department = departments[data.language][list(WEIGHTS).index(data.category)]
    factors = []
    if data.observed_extent == "extensive":
        factors.append("The resident marked the visible extent as extensive.")
    if data.access_blocked:
        factors.append("The resident reported blocked public access.")
    if not factors:
        factors.append("Extent and access impact need confirmation.")
    suggested = "Critical" if data.access_blocked and data.observed_extent == "extensive" else (
        "High" if data.access_blocked or data.observed_extent == "extensive" else
        "Low" if data.observed_extent == "limited" else "Medium")
    suffix = {"en": "Severity", "te": "తీవ్రత", "hi": "गंभीरता"}[data.language]
    prefix = {"en": "Suggested department", "te": "సూచించిన విభాగం", "hi": "सुझाया गया विभाग"}[data.language]
    summary = template.format(title=title, landmark=data.landmark or fallback_location[data.language],
                              description=data.description[:1500])
    severity = severity_labels[data.language][levels.index(data.severity)]
    return {"title": title, "description": f"{summary}\n{suffix}: {severity}\n{prefix}: {department}",
            "source": "template", "department": department,
            "suggested_severity": suggested, "severity_factors": factors}
