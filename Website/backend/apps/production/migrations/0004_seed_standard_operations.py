"""
Create the five standard footwear operations used on the factory floor.
Rates start at 0 so the owner sets the real piece rates; existing operations
with the same name keep their rate.
"""
from django.db import migrations

STANDARD_OPERATIONS = [
    # name, sequence, creator, consumer, final, description
    ("Upper Making", 1, True, False, False, "Upperman shapes the upper. Adds to the upper pool."),
    ("Upper Stitching", 2, False, False, False, "Upper stitcher stitches the shaped upper."),
    ("Sole Cutting", 3, False, False, False, "Battam man cuts the sole."),
    ("Sole Fixing", 4, False, True, False, "Battam man fixes the sole to an upper. Uses the upper pool."),
    ("Finishing & Packing", 5, False, False, True,
     "Finish man cleans and packs. Adds finished dozens to Pakistan Ready stock."),
]


def seed(apps, schema_editor):
    Operation = apps.get_model("production", "ProductionOperation")
    for name, seq, creator, consumer, final, description in STANDARD_OPERATIONS:
        op, created = Operation.objects.get_or_create(name=name, defaults={"sequence": seq})
        op.sequence = seq
        op.is_upper_creator = creator
        op.is_upper_consumer = consumer
        op.is_final_step = final
        if not op.description:
            op.description = description
        op.save()


class Migration(migrations.Migration):
    dependencies = [("production", "0003_alter_productionoperation_options_and_more")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
