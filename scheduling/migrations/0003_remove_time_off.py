from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("scheduling", "0002_remove_shift_trades")]

    operations = [
        migrations.DeleteModel(name="TimeOffDay"),
        migrations.DeleteModel(name="TimeOff"),
    ]
