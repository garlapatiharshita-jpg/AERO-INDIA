import os
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import r2_score, mean_absolute_error, mean_squared_error

# --------------------------------------------------
# Find project folder
# --------------------------------------------------

project_folder = os.path.dirname(
    os.path.dirname(
        os.path.abspath(__file__)
    )
)

# --------------------------------------------------
# Load merged dataset
# --------------------------------------------------

file_path = os.path.join(
    project_folder,
    "Satellite_Data",
    "ML_SATELLITE_CPCB_AQI_MERGED_Dec2025.csv"
)

df = pd.read_csv(file_path)

print("Dataset loaded successfully!")
print("Total records:", len(df))

# --------------------------------------------------
# Select satellite features and AQI target
# --------------------------------------------------

features = ["HCHO", "NO2"]
target = "Estimated_AQI"

# Keep required columns
model_data = df[features + [target]].copy()

# Remove missing values
model_data = model_data.dropna()

print("Usable records:", len(model_data))

# --------------------------------------------------
# Prepare input and target
# --------------------------------------------------

X = model_data[features]
y = model_data[target]

# --------------------------------------------------
# Split into training and testing data
# --------------------------------------------------

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42
)

print("Training records:", len(X_train))
print("Testing records:", len(X_test))

# --------------------------------------------------
# Train Random Forest model
# --------------------------------------------------

model = RandomForestRegressor(
    n_estimators=100,
    random_state=42,
    n_jobs=-1
)

model.fit(X_train, y_train)

# --------------------------------------------------
# Predict AQI
# --------------------------------------------------

y_pred = model.predict(X_test)

# --------------------------------------------------
# Calculate evaluation metrics
# --------------------------------------------------

r2 = r2_score(y_test, y_pred)
mae = mean_absolute_error(y_test, y_pred)
rmse = mean_squared_error(y_test, y_pred) ** 0.5

# --------------------------------------------------
# Display results
# --------------------------------------------------

print("\n================================")
print("AQI ESTIMATION RESULTS")
print("================================")

print(f"R2   : {r2:.4f}")
print(f"MAE  : {mae:.4f}")
print(f"RMSE : {rmse:.4f}")

# --------------------------------------------------
# Feature importance
# --------------------------------------------------

print("\nFEATURE IMPORTANCE")

for feature, importance in zip(
    features,
    model.feature_importances_
):
    print(f"{feature}: {importance:.4f}")