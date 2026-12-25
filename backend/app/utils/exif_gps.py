"""Extract GPS latitude/longitude coordinates from image EXIF metadata."""

from __future__ import annotations

import io
from typing import Optional, Tuple

from PIL import ExifTags, Image


def _to_float(val) -> float:
    if hasattr(val, "numerator") and hasattr(val, "denominator"):
        return float(val.numerator) / float(val.denominator) if val.denominator else 0.0
    if isinstance(val, tuple) and len(val) == 2:
        return float(val[0]) / float(val[1]) if val[1] else 0.0
    return float(val)


def _dms_to_decimal(dms, ref: str) -> Optional[float]:
    try:
        degrees = _to_float(dms[0])
        minutes = _to_float(dms[1])
        seconds = _to_float(dms[2])
        decimal = degrees + (minutes / 60.0) + (seconds / 3600.0)
        if str(ref).upper() in ("S", "W"):
            decimal = -decimal
        if -180.0 <= decimal <= 180.0:
            return round(decimal, 6)
        return None
    except Exception:
        return None


def extract_exif_gps(image_bytes: bytes) -> Tuple[Optional[float], Optional[float]]:
    """Return (latitude, longitude) from EXIF GPSInfo tag if present, else (None, None)."""
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            exif = img.getexif()
            if not exif:
                return None, None

            gps_tag_id = None
            for tag_id, tag_name in ExifTags.TAGS.items():
                if tag_name == "GPSInfo":
                    gps_tag_id = tag_id
                    break

            if gps_tag_id is None:
                return None, None

            gps_ifd = exif.get_ifd(gps_tag_id)
            if not gps_ifd:
                return None, None

            gps_data = {
                ExifTags.GPSTAGS.get(k, k): v for k, v in gps_ifd.items()
            }

            lat_dms = gps_data.get("GPSLatitude")
            lat_ref = gps_data.get("GPSLatitudeRef")
            lon_dms = gps_data.get("GPSLongitude")
            lon_ref = gps_data.get("GPSLongitudeRef")

            if not (lat_dms and lat_ref and lon_dms and lon_ref):
                return None, None

            lat = _dms_to_decimal(lat_dms, lat_ref)
            lon = _dms_to_decimal(lon_dms, lon_ref)

            if lat is not None and lon is not None and -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
                return lat, lon
            return None, None
    except Exception:
        return None, None
