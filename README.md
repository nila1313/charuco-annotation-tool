# ChArUco annotation tool

Open `index.html` in a desktop browser. The included synthetic image is ready to annotate. To work on your own photographs, choose **Add local images** and select one or more files. The tool runs offline and keeps images and edits in browser memory. **Export JSON before closing or refreshing the page.**

## Annotating corners

1. Orient the image using the marker pattern on the numbered board map. This tool uses a 7 × 7 ChArUco board with dictionary DICT_4X4_50 and a marker-to-square length ratio of 0.7. Intersection IDs run from 0 to 35 across successive rows in the map.
2. Select an ID and click its checkerboard intersection. Click again to move it. Zoom and scroll for fine placement. Coordinates refer to source-image pixels with the top-left pixel center at (0, 0).
3. Choose **Absent** for a hidden or out-of-frame corner, **Uncertain** for ambiguity, or **Clear ID** to remove its entry. After classifying all 36 IDs, check **All 36 IDs reviewed**. Changing a corner clears that check. **Undo** reverses the last edit or import, up to 100 operations per session.
4. Switch images with the image menu. **Export JSON** downloads the annotations for all loaded images. To resume, reopen the tool, select the same original files, then import your JSON. Import replaces the records for matching images and checks the entire file before applying any changes.

## JSON format

The root contains the schema string `charuco-annotations-v1` and a `frames` object. Each key is a JSON-encoded array of file name, decoded width, decoded height, byte size and last-modified timestamp in milliseconds. The example uses null for the last two fields. Renaming or modifying a file changes its key. An export contains file metadata and labels. Image bytes stay in the browser.

Each frame contains a boolean `reviewed` and an `ids` object keyed by intersection ID. A visible point has `status`, `x` and `y`. Absent and uncertain points contain only their status. Unmarked IDs are omitted.

## Assets and checks

The numbered reference and perspective-warped synthetic example use the ChArUco board layout and predefined ArUco dictionary from [OpenCV](https://opencv.org/). See [OpenCV licensing](https://opencv.org/license/).

Run `node --test test_ui.js` with Node.js 20 or later for the offline interface tests.
