
import os
import random
import numpy as np
import pandas as pd
import tensorflow as tf

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import joblib

# --------------------------------------------------
# 1. Set random seeds for reproducibility
# --------------------------------------------------

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
tf.random.set_seed(SEED)

# --------------------------------------------------
# 2. Locate project folder and dataset
# --------------------------------------------------

project_folder = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

file_path = os.path.join(
    project_folder,
    "Satellite_Data",
    "ML_SATELLITE_CPCB_AQI_MERGED_Dec2025.csv"
)

results_folder = os.path.join(project_folder, "Results")
os.makedirs(results_folder, exist_ok=True)

# --------------------------------------------------
# 3. Load dataset
# --------------------------------------------------

df = pd.read_csv(file_path)

print("Dataset loaded successfully!")
print("Total records:", len(df))

features = ["HCHO", "NO2"]
target = "Estimated_AQI"

# Keep required columns and metadata
model_data = df[features + [target, "Date", "Station_ID"]].copy()

# Convert model columns to numeric
for column in features + [target]:
    model_data[column] = pd.to_numeric(
        model_data[column], errors="coerce"
    )

# Remove missing and infinite values
model_data = model_data.replace([np.inf, -np.inf], np.nan)
model_data = model_data.dropna(
    subset=features + [target]
).reset_index(drop=True)

print("Usable records:", len(model_data))

# --------------------------------------------------
# 4. Prepare input and target
# --------------------------------------------------

X = model_data[features].to_numpy(dtype=np.float32)
y = model_data[target].to_numpy(dtype=np.float32).reshape(-1, 1)

# --------------------------------------------------
# 5. Split training and testing data
# --------------------------------------------------

indices = np.arange(len(model_data))

train_indices, test_indices = train_test_split(
    indices,
    test_size=0.20,
    random_state=SEED
)

X_train = X[train_indices]
X_test = X[test_indices]

y_train = y[train_indices]
y_test = y[test_indices]

print("Training records:", len(X_train))
print("Testing records:", len(X_test))

# --------------------------------------------------
# 6. Normalize input and target data
# Fit scalers only on training data
# --------------------------------------------------

x_scaler = StandardScaler()
y_scaler = StandardScaler()

X_train_scaled = x_scaler.fit_transform(X_train)
X_test_scaled = x_scaler.transform(X_test)

y_train_scaled = y_scaler.fit_transform(y_train)

# --------------------------------------------------
# 7. Build neural network
# --------------------------------------------------

model = tf.keras.Sequential([
    tf.keras.layers.Input(shape=(2,)),
    tf.keras.layers.Dense(64, activation="relu"),
    tf.keras.layers.Dense(32, activation="relu"),
    tf.keras.layers.Dense(1, activation="linear")
])

model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
    loss="mean_squared_error",
    metrics=["mae"]
)

print("\nNeural network architecture:")
model.summary()

# --------------------------------------------------
# 8. Train neural network
# --------------------------------------------------

early_stopping = tf.keras.callbacks.EarlyStopping(
    monitor="val_loss",
    patience=12,
    restore_best_weights=True
)

history = model.fit(
    X_train_scaled,
    y_train_scaled,
    validation_split=0.20,
    epochs=100,
    batch_size=32,
    callbacks=[early_stopping],
    verbose=1
)

# --------------------------------------------------
# 9. Predict AQI on test data
# --------------------------------------------------

predictions_scaled = model.predict(X_test_scaled, verbose=0)

y_pred = y_scaler.inverse_transform(
    predictions_scaled
).flatten()

y_actual = y_test.flatten()

# --------------------------------------------------
# 10. Evaluate model
# --------------------------------------------------

mae = mean_absolute_error(y_actual, y_pred)
rmse = np.sqrt(mean_squared_error(y_actual, y_pred))
r2 = r2_score(y_actual, y_pred)

print("\n================================")
print("DEEP LEARNING AQI RESULTS")
print("================================")
print("Model: Feedforward Neural Network")
print("Input features:", features)
print("Target:", target)
print("Training records:", len(X_train))
print("Testing records:", len(X_test))
print(f"MAE  : {mae:.4f}")
print(f"RMSE : {rmse:.4f}")
print(f"R2   : {r2:.4f}")

# --------------------------------------------------
# 11. Save trained model and scalers
# --------------------------------------------------

model_path = os.path.join(
    results_folder,
    "deep_learning_aqi_model.keras"
)

model.save(model_path)

joblib.dump(
    x_scaler,
    os.path.join(results_folder, "deep_learning_x_scaler.pkl")
)

joblib.dump(
    y_scaler,
    os.path.join(results_folder, "deep_learning_y_scaler.pkl")
)

# --------------------------------------------------
# 12. Save predictions
# --------------------------------------------------

test_metadata = model_data.iloc[test_indices][
    ["Date", "Station_ID", "HCHO", "NO2"]
].copy()

test_metadata["Actual_AQI"] = y_actual
test_metadata["Predicted_AQI"] = y_pred

predictions_path = os.path.join(
    results_folder,
    "deep_learning_aqi_predictions.csv"
)

test_metadata.to_csv(predictions_path, index=False)

# --------------------------------------------------
# 13. Save training history
# --------------------------------------------------

history_path = os.path.join(
    results_folder,
    "deep_learning_training_history.csv"
)

pd.DataFrame(history.history).to_csv(
    history_path,
    index=False
)

# --------------------------------------------------
# 14. Save evaluation metrics
# --------------------------------------------------

metrics_path = os.path.join(
    results_folder,
    "deep_learning_aqi_metrics.csv"
)

pd.DataFrame([{
    "Model": "Feedforward Neural Network",
    "Features": "HCHO, NO2",
    "Target": target,
    "Training_Records": len(X_train),
    "Testing_Records": len(X_test),
    "MAE": mae,
    "RMSE": rmse,
    "R2": r2
}]).to_csv(metrics_path, index=False)

print("\n================================")
print("FILES SAVED SUCCESSFULLY")
print("================================")
print("Model:", model_path)
print("Predictions:", predictions_path)
print("Training history:", history_path)
print("Metrics:", metrics_path)
print("\nNeural network training completed!")
