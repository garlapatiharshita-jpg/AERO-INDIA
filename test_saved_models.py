
import numpy as np
import joblib
import tensorflow as tf
from pathlib import Path

results = Path("Results")

# Example HCHO and Satellite NO2 values
sample = np.array([[0.00020, 0.00010]], dtype=np.float32)

models = [
    {
        "name": "Standard Deep Learning",
        "model": "deep_learning_aqi_model.keras",
        "x_scaler": "deep_learning_x_scaler.pkl",
        "y_scaler": "deep_learning_y_scaler.pkl",
    },
    {
        "name": "Station-wise Deep Learning",
        "model": "station_wise_deep_learning_model.keras",
        "x_scaler": "station_wise_x_scaler.pkl",
        "y_scaler": "station_wise_y_scaler.pkl",
    },
]

for item in models:
    print("\n==============================")
    print(item["name"])
    print("==============================")

    model = tf.keras.models.load_model(
        results / item["model"]
    )

    x_scaler = joblib.load(
        results / item["x_scaler"]
    )

    y_scaler = joblib.load(
        results / item["y_scaler"]
    )

    scaled_input = x_scaler.transform(sample)
    scaled_prediction = model.predict(
        scaled_input, verbose=0
    )

    prediction = y_scaler.inverse_transform(
        scaled_prediction
    )

    print("Scaled input:", scaled_input)
    print("Predicted AQI:", float(prediction[0, 0]))

print("\nBoth model tests completed.")
