// DOM Elements
const fileInput = document.getElementById('fileInput');
const removeBtn = document.getElementById('removeBtn');
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');
const originalImage = document.getElementById('originalImage');
const processedImage = document.getElementById('processedImage');
const loadingSpinner = document.getElementById('loadingSpinner');
const statusMessage = document.getElementById('statusMessage');
const uploadSection = document.querySelector('.upload-section');

// dialog elements (replaces alert/popups)
const dialogOverlay = document.getElementById('dialogOverlay');
const dialogText = document.getElementById('dialogText');
const dialogOkBtn = document.getElementById('dialogOk');

// transform controls
const rotateLeftBtn = document.getElementById('rotateLeftBtn');
const rotateRightBtn = document.getElementById('rotateRightBtn');
const flipHBtn = document.getElementById('flipHBtn');
const flipVBtn = document.getElementById('flipVBtn');

let originalImageData = null;
let processedImageData = null;

// transform state
let rotation = 0; // in degrees
let flipH = false;
let flipV = false;

// File Input Change Handler
fileInput.addEventListener('change', handleFileSelect);

// Drag and Drop
uploadSection.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadSection.classList.add('dragover');
});

uploadSection.addEventListener('dragleave', () => {
    uploadSection.classList.remove('dragover');
});

uploadSection.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadSection.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        fileInput.files = files;
        handleFileSelect();
    }
});

// utility to toggle filter & transform inputs
const filterHint = document.getElementById('filterHint');
function setFilterControlsEnabled(enabled) {
    if (filterHint) {
        filterHint.style.display = enabled ? 'none' : 'block';
    }
    const elements = [
        brightnessInput, exposureInput, contrastInput,
        saturateInput, blurInput, grayscaleCheckbox,
        invertCheckbox, resetFiltersBtn, ...presetButtons,
        rotateLeftBtn, rotateRightBtn, flipHBtn, flipVBtn
    ];
    elements.forEach(el => {
        if (el instanceof NodeList || el instanceof Array) return;
        el.disabled = !enabled;
    });
}

// dialog helper
function showDialog(message) {
    dialogText.textContent = message;
    dialogOverlay.classList.remove('hidden');
}

dialogOkBtn.addEventListener('click', () => {
    dialogOverlay.classList.add('hidden');
});

// helper to update transform style on current image
function updateTransform() {
    // apply same transform to both images so switching views keeps the effect
    const imgs = [originalImage, processedImage];
    imgs.forEach(img => {
        if (!img || !img.src) return;
        let transformStr = '';
        if (rotation) transformStr += ` rotate(${rotation}deg)`;
        if (flipH || flipV) transformStr += ` scale(${flipH ? -1 : 1},${flipV ? -1 : 1})`;
        img.style.transform = transformStr.trim();
    });
}

// Handle File Selection
function handleFileSelect() {
    const file = fileInput.files[0];
    
    if (!file) return;
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
        showStatus('Please select a valid image file', 'error');
        return;
    }
    
    // Validate file size (max 3MB)
    if (file.size > 3 * 1024 * 1024) {
        showStatus('Image size should be less than 3MB', 'error');
        showDialog('Selected image is too large. Please choose a file under 3 MB.');
        return;
    }
    
    // Read and display original image
    const reader = new FileReader();
    reader.onload = (e) => {
        originalImageData = e.target.result;
        originalImage.src = originalImageData;
        originalImage.style.display = 'block';
        removeBtn.disabled = false;
        // allow downloading original even before background removal
        downloadBtn.disabled = false;
        processedImage.src = '';
        processedImage.style.display = 'none';
        processedImageData = null;
        showStatus('Image loaded successfully', 'success');
        setFilterControlsEnabled(true);
        // reset any existing transforms/filters
        resetFilters();
        rotation = 0; flipH = false; flipV = false;
        updateTransform();
    };
    reader.readAsDataURL(file);
}

// Remove Background
removeBtn.addEventListener('click', async () => {
    if (!originalImageData) return;
    
    showLoading(true);
    showStatus('');
    
    try {
        const formData = new FormData();
        
        // Convert data URL to blob
        const response = await fetch(originalImageData);
        const blob = await response.blob();
        formData.append('image', blob);
        
        // Send to backend
        const result = await fetch('/remove-bg', {
            method: 'POST',
            body: formData
        });
        
        if (!result.ok) {
            throw new Error(`HTTP error! status: ${result.status}`);
        }
        
        // Get processed image
        const processedBlob = await result.blob();
        processedImageData = URL.createObjectURL(processedBlob);
        processedImage.src = processedImageData;
        processedImage.style.display = 'block';
        downloadBtn.disabled = false;
        
        // keep any active filters on the new processed image
        applyFilters();
        
        showStatus('Background removed successfully!', 'success');
    } catch (error) {
        console.error('Error:', error);
        // differentiate network/offline errors
        if (error instanceof TypeError && error.message === 'Failed to fetch') {
            showStatus('Network error: please check your internet connection.', 'error');
            showDialog('Unable to reach server. Please ensure you are online and try again.');
        } else {
            showStatus('Failed to remove background. Please try again.', 'error');
        }
    } finally {
        showLoading(false);
    }
});

// Download Image (include filters)
downloadBtn.addEventListener('click', () => {
    // choose whichever image is visible – prefer processed
    const img = getCurrentImageElement();
    if (!img || !img.src) return;

    // draw onto canvas with current css filters and transforms
    const canvas = document.createElement('canvas');
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    // account for 90/270 degree rotation by swapping dims
    if (rotation % 180 !== 0) {
        canvas.width = h;
        canvas.height = w;
    } else {
        canvas.width = w;
        canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.filter = img.style.filter || 'none';
    ctx.save();
    // move to center for rotation/flip
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, -w / 2, -h / 2);
    ctx.restore();

    canvas.toBlob(blob => {
        if (!blob) {
            showStatus('Failed to download image.', 'error');
            return;
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `image-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showStatus('Image downloaded successfully!', 'success');
    }, 'image/png');
});

// Reset
resetBtn.addEventListener('click', () => {
    fileInput.value = '';
    originalImage.src = '';
    originalImage.style.display = 'none';
    processedImage.src = '';
    processedImage.style.display = 'none';
    removeBtn.disabled = true;
    downloadBtn.disabled = true;
    originalImageData = null;
    processedImageData = null;
    showStatus('');
    setFilterControlsEnabled(false);
    
    if (processedImageData) {
        URL.revokeObjectURL(processedImageData);
    }
});

// Helper Functions
function showLoading(show) {
    if (show) {
        loadingSpinner.classList.remove('hidden');
    } else {
        loadingSpinner.classList.add('hidden');
    }
}

// ----- filter / editing support -----
const brightnessInput = document.getElementById('brightness');
const exposureInput = document.getElementById('exposure');
const contrastInput = document.getElementById('contrast');
const saturateInput = document.getElementById('saturate');
const blurInput = document.getElementById('blur');
const grayscaleCheckbox = document.getElementById('grayscale');
const invertCheckbox = document.getElementById('invert');
const presetButtons = document.querySelectorAll('.preset-btn');
const resetFiltersBtn = document.getElementById('resetFiltersBtn');

// object to hold current filter values
let filters = {
    brightness: 0,
    exposure: 0,
    contrast: 0,
    saturate: 0,
    blur: 0,
    grayscale: false,
    invert: false
};

function updateValueSpans() {
    ['brightness','exposure','contrast','saturate','blur'].forEach(name => {
        const span = document.getElementById(name + 'Val');
        const input = document.getElementById(name);
        if (span && input) span.textContent = input.value;
    });
}

function getCurrentImageElement() {
    // apply filters to processed if visible otherwise original
    if (processedImage && processedImage.src && processedImage.style.display !== 'none') {
        return processedImage;
    }
    return originalImage;
}

function applyFilters() {
    const img = getCurrentImageElement();
    if (!img) return;

    // compute brightness factor from brightness + exposure
    const brightnessFactor = (100 + filters.brightness + filters.exposure) / 100;
    const contrastFactor = (100 + filters.contrast) / 100;
    const saturateFactor = (100 + filters.saturate) / 100;

    let filterString = `brightness(${brightnessFactor}) contrast(${contrastFactor}) saturate(${saturateFactor})`;
    if (filters.blur) {
        filterString += ` blur(${filters.blur}px)`;
    }
    if (filters.grayscale) {
        filterString += ' grayscale(100%)';
    }
    if (filters.invert) {
        filterString += ' invert(100%)';
    }

    img.style.filter = filterString;
    updateTransform();
}

function resetFilters() {
    brightnessInput.value = 0;
    exposureInput.value = 0;
    contrastInput.value = 0;
    saturateInput.value = 0;
    blurInput.value = 0;
    grayscaleCheckbox.checked = false;
    invertCheckbox.checked = false;

    // update value display spans
    ['brightness','exposure','contrast','saturate','blur'].forEach(name => {
        const span = document.getElementById(name + 'Val');
        if (span) span.textContent = '0';
    });

    filters = {
        brightness: 0,
        exposure: 0,
        contrast: 0,
        saturate: 0,
        blur: 0,
        grayscale: false,
        invert: false
    };

    // also reset transforms
    rotation = 0;
    flipH = false;
    flipV = false;

    applyFilters();
}

// event listeners for sliders and checkboxes
[brightnessInput, exposureInput, contrastInput, saturateInput, blurInput].forEach(input => {
    input.addEventListener('input', () => {
        const name = input.id;
        filters[name] = parseFloat(input.value);
        // update display value if span exists
        const valSpan = document.getElementById(name + 'Val');
        if (valSpan) valSpan.textContent = input.value;
        applyFilters();
    });
});

grayscaleCheckbox.addEventListener('change', () => {
    filters.grayscale = grayscaleCheckbox.checked;
    applyFilters();
});

invertCheckbox.addEventListener('change', () => {
    filters.invert = invertCheckbox.checked;
    applyFilters();
});

// preset buttons
presetButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-preset');
        switch (preset) {
            case 'none':
                resetFilters();
                break;
            case 'bw':
                resetFilters();
                filters.grayscale = true;
                grayscaleCheckbox.checked = true;
                applyFilters();
                break;
            case 'vintage':
                resetFilters();
                filters.contrast = 20;
                contrastInput.value = 20;
                filters.saturate = -30;
                saturateInput.value = -30;
                filters.brightness = 10;
                brightnessInput.value = 10;
                updateValueSpans();
                applyFilters();
                break;
            case 'cool':
                resetFilters();
                filters.saturate = 30;
                saturateInput.value = 30;
                filters.brightness = -5;
                brightnessInput.value = -5;
                updateValueSpans();
                applyFilters();
                break;
            case 'warm':
                resetFilters();
                filters.brightness = 15;
                brightnessInput.value = 15;
                filters.contrast = 10;
                contrastInput.value = 10;
                updateValueSpans();
                applyFilters();
                break;
        }
    });
});

// transform button listeners
rotateLeftBtn.addEventListener('click', () => {
    rotation = (rotation - 90) % 360;
    updateTransform();
});
rotateRightBtn.addEventListener('click', () => {
    rotation = (rotation + 90) % 360;
    updateTransform();
});
flipHBtn.addEventListener('click', () => {
    flipH = !flipH;
    updateTransform();
});
flipVBtn.addEventListener('click', () => {
    flipV = !flipV;
    updateTransform();
});

resetFiltersBtn.addEventListener('click', () => {
    resetFilters();
});

// ensure filters reset whenever a new image loads or the form resets
fileInput.addEventListener('change', resetFilters);
resetBtn.addEventListener('click', resetFilters);

// start with editing controls disabled until an image is selected
setFilterControlsEnabled(false);


// Optional: Auto-hide success messages after 3 seconds
statusMessage.addEventListener('transitionend', () => {
    if (statusMessage.classList.contains('success')) {
        setTimeout(() => {
            if (statusMessage.classList.contains('success')) {
                statusMessage.classList.add('hidden');
            }
        }, 3000);
    }
});

function showStatus(message, type = 'info') {
    if (!message) {
        statusMessage.classList.add('hidden');
        statusMessage.textContent = '';
        statusMessage.className = 'status-message';
        return;
    }
    
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    statusMessage.classList.remove('hidden');
}

// Optional: Auto-hide success messages after 3 seconds
statusMessage.addEventListener('transitionend', () => {
    if (statusMessage.classList.contains('success')) {
        setTimeout(() => {
            if (statusMessage.classList.contains('success')) {
                statusMessage.classList.add('hidden');
            }
        }, 3000);
    }
});
