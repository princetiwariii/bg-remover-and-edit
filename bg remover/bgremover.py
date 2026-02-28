"""Simple Flask backend for the BG remover front end.

This script expects to live alongside index.html, script.js, style.css, etc.
By default Flask looks for templates in a "templates" folder and static files
in "static".  To keep your existing layout we configure the app to use the
current directory for static content and simply send the HTML file directly.

Dependencies:
    pip install flask rembg pillow
"""

from flask import Flask, render_template, request, send_file, send_from_directory
from rembg import remove
from PIL import Image
import io
import os

# serve static files (css/js) from project root so front end can reference them
app = Flask(__name__, static_folder='static', template_folder='templates')

@app.route('/')
def home():
    # return the HTML page; Flask will serve linked CSS/JS as static assets
    return render_template('index.html')

@app.route('/remove-bg', methods=['POST'])
def remove_bg():
    # simple handler that accepts an uploaded image and returns PNG with BG removed
    if 'image' not in request.files:
        return 'No image provided', 400

    file = request.files['image']
    try:
        input_image = Image.open(file.stream)
    except Exception as e:
        return f'Invalid image: {e}', 400

    output = remove(input_image)

    byte_io = io.BytesIO()
    output.save(byte_io, 'PNG')
    byte_io.seek(0)

    return send_file(byte_io, mimetype='image/png')
    
import os

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    app.run(host="0.0.0.0", port=port)

