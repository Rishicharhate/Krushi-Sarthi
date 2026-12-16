# Dataset sources

The two CSV files in this directory are copies of standard, widely-used public
datasets (originally published on Kaggle), fetched via the GitHub mirror
[`Suryam-2023/Crop-and-Fertilizer-Recommendation-System`](https://github.com/Suryam-2023/Crop-and-Fertilizer-Recommendation-System)
since Kaggle itself requires an account/API key to download programmatically.
Cite the original Kaggle listings in the report, not the GitHub mirror.

## `crop_recommendation.csv`

- **2200 rows, 22 balanced crop classes** (100 rows each).
- Columns: `N`, `P`, `K` (soil nutrient ratios, kg/ha equivalents), `temperature`
  (°C), `humidity` (%), `ph`, `rainfall` (mm) → `label` (crop name).
- Originally: Atharva Ingle, "Crop Recommendation Dataset", Kaggle.

## `fertilizer_prediction.csv`

- **99 rows, 7 fertilizer classes** (Urea, DAP, 14-35-14, 28-28, 17-17-17,
  20-20, 10-26-26) — small; document this honestly in the report rather than
  overstating the model's reliability.
- Columns: `Temparature` [sic, source typo], `Humidity ` [sic, trailing
  space in the source header], `Moisture`, `Soil Type`, `Crop Type`,
  `Nitrogen`, `Potassium`, `Phosphorous` → `Fertilizer Name`.
- Originally: Gaurav "Aksha" (gdabhishek), "Fertilizer Prediction", Kaggle.
- `train.py` renames every column to clean snake_case on load — the typos
  above only exist in this raw CSV, never downstream.

## `leaf_features.npz`

Photo features (2 views x 768 numbers) for `app/ml/disease/retrain.py`. The photos
themselves are not stored here. Check each collection's licence before any
commercial use, and cite it in the report.

- **train, PlantDoc:** `pratikkayal/PlantDoc-Dataset` (GitHub), train split, 2,342 photos.
- **train, field crops (Hugging Face), about 7,860 photos, at most about 270 per class and label source:**
  `InriaXagriscienceFM/20k_multi_class_crop_disease_kaggle_classification`,
  `nahidur415/onion-leaf-disease`, `Project-AgML/COLD_onion_leaf_disease_classification`,
  `anandvermagmailcom/soybean-leaf-diseases`, `Project-AgML/soybean_leaf_disease_classification` (first part only), `yashalnawaid/cosev-cotton-leaf-clean`,
  `Project-AgML/cotton_leaf_disease_classification_bangladesh_2`,
  `Project-AgML/groundnut_leaf_disease_classification` and `..._2`,
  `Project-AgML/rice_leaf_disease_classification_india`, `..._bd` and
  `Project-AgML/Dhan-Shomadhan_rice_leaf_disease_classification`.
  Early and late groundnut leaf spot are merged into one class.
- **test:** PlantDoc test split, 236 photos. **web:** 143 openly licensed photos
  found through Openverse and picked by hand. Neither is trained on.
