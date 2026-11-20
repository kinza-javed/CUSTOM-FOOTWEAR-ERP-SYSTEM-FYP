"""Shared field validators."""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator

ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"]

image_extension_validator = FileExtensionValidator(allowed_extensions=ALLOWED_IMAGE_EXTENSIONS)


def validate_image_size(file):
    limit = settings.MAX_UPLOAD_IMAGE_BYTES
    if file.size > limit:
        raise ValidationError(f"Image is too large. The maximum size is {limit // (1024 * 1024)} MB.")


IMAGE_VALIDATORS = [image_extension_validator, validate_image_size]
