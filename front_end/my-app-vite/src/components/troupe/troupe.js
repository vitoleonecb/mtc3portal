/*! Troupe v1.0.0 | UMD build: <script src="troupe.js"> gives window.Troupe, require() gives the object. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.Troupe = factory(); })(typeof self !== "undefined" ? self : this, function () {
/* Troupe: animated SVG theater-crew characters.
 * No dependencies. Pair with troupe.css. See README.md for the full contract.
 */
var RIG = [{"id":"sprout","name":"Sprout","color":"#57A15E","ink":"#1d1416","w":88.4,"orig":{"h":339.0,"w":89.0,"dupes":0},"fills":[{"d":"M 41.74,157.73 C 41.74,208.69 46.27,249.99 51.86,249.99 C 57.45,249.99 61.98,208.69 61.98,157.73 C 61.98,141.34 68.31,143.03 69.83,135.58 C 71.07,129.53 69.14,117.45 58.04,84.69 C 64.27,80.72 57.92,34.69 60.82,30.80 C 80.55,4.32 23.29,33.62 14.41,43.43 C 10.66,47.57 33.16,47.59 51.86,65.46 C 46.79,67.48 45.44,73.73 45.69,82.17 C 46.35,104.55 58.24,142.35 41.74,157.73","rule":"nonzero"}],"outline":["M 45.69,82.17 C 45.52,92.91 44.49,123.08 41.74,157.73 C 41.74,208.69 46.27,249.99 51.86,249.99","M 60.82,30.80 C 80.55,4.32 23.29,33.62 14.41,43.43 C 10.66,47.57 33.16,47.59 51.86,65.46 C 46.79,67.48 45.44,73.73 45.69,82.17 C 46.35,104.55 58.24,142.35 41.74,157.73","M 51.86,249.99 C 57.45,249.99 61.98,208.69 61.98,157.73 C 61.98,141.34 68.31,143.03 69.83,135.58","M 51.86,249.99 C 49.89,234.39 47.12,195.84 51.86,166.47","M 60.82,30.80 C 57.92,34.69 64.27,80.72 58.04,84.69 C 69.14,117.45 71.07,129.53 69.83,135.58","M 60.82,30.80 C 65.47,48.80 82.38,128.59 69.83,135.58","M 49.51,33.52 C 47.85,31.51 44.77,28.70 45.69,33.52"],"arms":[{"cls":"armB","pivot":[57.2,84.7],"fill":null,"lines":["M57.2 84.7C73.2 70.3 77.2 88.7 68.2 131.6"],"hand":[68.2,131.6]},{"cls":"armF","pivot":[47.9,87.7],"fill":null,"lines":["M47.9 87.7C43.9 105.1 40.2 134.1 43.7 145.7"],"hand":[43.7,145.7]}],"neck":68.5,"hip":158.7,"split":51.9,"headPivot":[54.4,69.9],"hips":[[46.2,158.7],[57.1,158.7]],"top":[44.2,20],"crown":[61.3,20.0],"facing":-1,"scale":1,"shape":"S-curve stalk, beak back"},{"id":"ember","name":"Ember","color":"#994242","ink":"#1d1416","w":143.0,"orig":{"h":174.0,"w":87.0,"dupes":0},"fills":[{"d":"M 70.19,163.43 C 70.19,211.24 65.88,250.0 60.56,250.0 C 55.24,250.0 50.93,211.24 50.93,163.43 C 50.93,148.05 44.91,149.63 43.45,142.65 C 42.27,136.97 45.29,154.74 55.85,124.01 C 49.92,120.28 44.57,87.44 41.81,83.78 C 24.10,60.36 116.46,14.97 128.21,20.45 C 136.21,24.83 80.77,57.82 60.56,76.86 C 65.39,78.75 66.67,84.61 66.44,92.53 C 65.81,113.53 54.49,149.0 70.19,163.43","rule":"nonzero"}],"outline":["M 70.19,163.43 C 70.19,211.24 65.88,250.0 60.56,250.0","M 41.81,83.78 C 24.10,60.36 116.46,14.97 128.21,20.45 C 136.21,24.83 80.77,57.82 60.56,76.86 C 65.39,78.75 66.67,84.61 66.44,92.53 C 65.81,113.53 54.49,149.0 70.19,163.43","M 60.56,250.0 C 55.24,250.0 50.93,211.24 50.93,163.43 C 50.93,148.05 44.91,149.63 43.45,142.65","M 60.56,250.0 C 62.44,235.35 65.07,199.18 60.56,171.63","M 41.81,83.78 C 44.57,87.44 49.92,120.28 55.85,124.01 C 45.29,154.74 42.27,136.97 43.45,142.65","M 65.29,59.0 C 66.86,57.11 69.79,54.48 68.92,59.0"],"arms":[{"cls":"armB","pivot":[42.4,85.4],"fill":null,"lines":["M 41.81,83.78 C 7.67,46.16 1.30,54.54 43.45,142.65"],"hand":[14.3,64.3]},{"cls":"armF","pivot":[66.2,93.4],"fill":null,"lines":["M 70.19,163.43 C 126.58,142.65 66.60,102.62 66.44,92.53"],"hand":[93.3,145.2]}],"neck":80.1,"hip":163.4,"split":60.8,"headPivot":[57.0,80.1],"hips":[[54.3,163.4],[66.2,163.4]],"top":[71.5,20],"crown":[125.4,20.0],"facing":1,"scale":0.9,"shape":"narrow column, long beak"},{"id":"shade","name":"Shade","color":"#D9D9D9","ink":"#1d1416","w":75.5,"orig":{"h":155.0,"w":32.0,"dupes":0},"fills":[{"d":"M 51.40,153.01 C 51.40,206.57 46.63,250.0 40.74,250.0 C 34.85,250.0 30.08,206.57 30.08,153.01 C 30.08,135.78 23.41,137.55 21.81,129.73 C 20.50,123.37 22.54,110.67 34.23,76.24 C 27.67,72.06 23.05,67.88 19.99,63.78 C -9.55,24.2 107.08,-7.25 40.74,56.02 C 46.08,58.15 47.50,64.71 47.24,73.58 C 46.55,97.11 34.02,136.85 51.40,153.01","rule":"nonzero"}],"outline":["M 47.24,73.58 C 47.42,84.88 48.50,116.58 51.40,153.01 C 51.40,206.57 46.63,250.0 40.74,250.0","M 19.99,63.78 C -9.55,24.2 107.08,-7.25 40.74,56.02 C 46.08,58.15 47.50,64.71 47.24,73.58 C 46.55,97.11 34.02,136.85 51.40,153.01","M 40.74,250.0 C 34.85,250.0 30.08,206.57 30.08,153.01 C 30.08,135.78 23.41,137.55 21.81,129.73","M 40.74,250.0 C 42.82,233.59 45.73,193.07 40.74,162.2","M 19.99,63.78 C 23.05,67.88 27.67,72.06 34.23,76.24 C 22.54,110.67 20.50,123.37 21.81,129.73","M 44.58,33.48 C 45.85,31.37 48.32,28.41 48.00,33.48"],"arms":[{"cls":"armB","pivot":[20.7,65.3],"fill":null,"lines":["M 19.99,63.78 C 15.09,82.7 8.59,122.38 21.81,129.73"],"hand":[16.1,122.0]},{"cls":"armF","pivot":[45.0,79.2],"fill":null,"lines":["M 45.00,79.2 C 49.00,95.4 51.60,122.4 48.60,133.2"],"hand":[48.6,133.2]}],"neck":60.8,"hip":152.8,"split":40.7,"headPivot":[32.5,62.3],"hips":[[35.5,152.8],[45.9,152.8]],"top":[37.8,20],"crown":[52.6,20.0],"facing":1,"scale":0.95,"shape":"hook head, thin stem"},{"id":"amber","name":"Amber","color":"#D2A478","ink":"#1d1416","w":111.5,"orig":{"h":550.4,"w":199.8,"dupes":0},"fills":[{"d":"M 68.03,44.28 C 139.19,19.52 0.82,4.70 31.51,45.19 C 31.67,45.39 31.82,45.59 31.98,45.80 C 35.10,49.84 39.03,54.96 40.36,81.37 C 35.14,96.50 31.29,105.91 28.70,112.23 C 25.27,120.63 24.05,123.60 24.83,127.31 C 23.99,135.66 23.99,152.10 23.99,169.72 C 23.99,224.15 49.28,249.66 55.61,249.99 C 55.61,249.99 55.62,249.99 55.64,249.99 C 55.65,249.99 55.66,249.99 55.67,249.99 C 55.69,249.99 55.70,249.99 55.71,250.0 C 55.72,250.0 55.73,250.0 55.74,250.0 C 61.85,250.0 88.00,217.24 88.00,162.44 C 84.53,139.55 76.73,122.97 70.13,108.94 C 64.03,95.96 58.96,85.17 59.30,73.60 C 59.37,71.46 59.10,69.60 58.85,67.80 C 58.01,61.94 57.26,56.66 68.03,44.28 M 55.74,160.78 L 55.74,250.0 C 57.89,233.22 60.92,192.36 55.74,160.78","rule":"evenodd"}],"outline":["M 55.64,249.99 C 55.62,249.99 55.61,249.99 55.61,249.99 C 49.28,249.66 23.99,224.15 23.99,169.72 C 23.99,152.10 23.99,135.66 24.83,127.31 C 24.05,123.60 25.27,120.63 28.70,112.23 C 31.29,105.91 35.14,96.50 40.36,81.37 C 39.03,54.96 35.10,49.84 31.98,45.80 C 31.82,45.59 31.67,45.39 31.51,45.19","M 88.00,162.44 C 84.53,139.55 76.73,122.97 70.13,108.94 C 64.03,95.96 58.96,85.17 59.30,73.60 C 59.37,71.46 59.10,69.60 58.85,67.80 C 58.01,61.94 57.26,56.66 68.03,44.28 C 139.19,19.52 0.82,4.70 31.51,45.19","M 88.00,162.44 C 88.00,217.24 61.85,250.0 55.74,250.0","M 55.74,250.0 C 57.89,233.22 60.92,192.36 55.74,160.78 L 55.74,250.0","M 63.85,32.48 C 65.66,30.32 69.03,27.30 68.03,32.48"],"arms":[{"cls":"armB","pivot":[31.8,47.0],"fill":"M 31.98,45.80 C 31.82,45.59 31.67,45.39 31.51,45.19 C 26.42,64.54 -0.79,172.68 24.83,127.31 C 24.05,123.60 25.27,120.63 28.70,112.23 C 31.29,105.91 35.14,96.50 40.36,81.37 C 39.03,54.96 35.10,49.84 31.98,45.80","lines":["M 31.51,45.19 C 26.42,64.54 -0.79,172.68 24.83,127.31"],"hand":[14.5,136.9]},{"cls":"armF","pivot":[59.3,73.7],"fill":null,"lines":["M 59.30,73.60 C 107.05,33.65 99.14,83.33 92.34,126.08 C 90.11,140.07 88.00,153.32 88.00,162.44"],"hand":[88.0,162.4]}],"neck":46.1,"hip":162.7,"split":55.7,"headPivot":[49.7,46.1],"hips":[[40.1,162.7],[71.0,162.7]],"top":[55.8,20],"crown":[58.2,20.0],"facing":1,"scale":1.08,"shape":"bell body, big hood"},{"id":"wick","name":"Wick","color":"#7886D2","ink":"#1d1416","scale":1.08,"facing":1,"fills":[{"d":"M 27.41,250.0 C 31.33,250.0 32.43,205.83 31.43,169.69 C 37.45,133.56 33.44,91.40 29.42,49.24 C 76.60,1.06 -3.19,20.64 21.39,49.24 C 18.38,91.40 17.38,133.56 21.39,169.69 C 20.39,205.83 23.50,250.0 27.41,250.0","rule":"nonzero"}],"outline":["M 27.41,250.0 C 31.33,250.0 32.43,205.83 31.43,169.69 C 37.45,133.56 33.44,91.40 29.42,49.24 C 76.60,1.06 -3.19,20.64 21.39,49.24 C 18.38,91.40 17.38,133.56 21.39,169.69 C 20.39,205.83 23.50,250.0 27.41,250.0","M 27.41,250.0 C 24.40,225.90 31.43,213.86 28.42,181.74","M 32.94,30.67 C 34.44,27.16 38.96,26.16 38.46,30.67"],"arms":[{"cls":"armB","pivot":[22.4,63.7],"fill":null,"lines":["M 22.40,63.70 C 18.38,78.05 10.35,102.04 15.87,111.58"],"hand":[15.0,109.7]},{"cls":"armF","pivot":[29.3,67.7],"fill":null,"lines":["M 29.32,67.71 C 47.99,50.95 52.61,72.43 32.53,129.95"],"hand":[32.5,129.9]}],"neck":49.2,"hip":169.7,"split":27.4,"headPivot":[25.4,51.3],"hips":[[23.9,169.7],[28.9,169.7]],"shape":"very tall reed, hook head","w":59.6,"crown":[37.8,20.0]},{"id":"cue","name":"Cue","color":"#C978D2","ink":"#1d1416","scale":0.86,"facing":1,"fills":[{"d":"M 45.52,250.0 C 59.82,250.0 77.52,209.3 67.52,176.0 C 89.52,139.4 52.52,96.7 50.52,54.0 C 76.02,48.9 74.12,20.0 48.62,20.0 C 24.82,20.0 12.72,47.2 36.52,54.0 C 34.52,96.70 1.52,139.40 19.52,176.0 C 9.52,209.3 31.22,250.0 45.52,250.0","rule":"nonzero"}],"outline":["M 45.52,250.0 C 59.82,250.0 77.52,209.3 67.52,176.0 C 89.52,139.4 52.52,96.7 50.52,54.0 C 76.02,48.9 74.12,20.0 48.62,20.0 C 24.82,20.0 12.72,47.2 36.52,54.0 C 34.52,96.70 1.52,139.40 19.52,176.0 C 9.52,209.3 31.22,250.0 45.52,250.0","M 45.52,250.0 C 42.52,227.8 49.52,216.7 46.52,188.0","M 49.02,36.3 C 50.52,32.8 55.02,31.8 54.52,36.3","M 48.52,60.0 C 51.32,102.79 50.72,145.5 48.32,171.99"],"arms":[{"cls":"armB","pivot":[36.5,68.6],"fill":"M 36.52,68.6 C 8.62,77.8 11.32,126.6 19.82,129.6 L 39.52,99.1 L 36.52,68.6","lines":["M 36.52,68.6 C 8.62,77.8 11.32,126.6 19.82,129.60"],"hand":[16.0,124.3]},{"cls":"armF","pivot":[51.7,72.6],"fill":null,"lines":["M 51.72,72.6 C 55.72,89.0 65.32,116.30 59.12,127.19"],"hand":[60.0,125.2]}],"neck":54.0,"hip":176.0,"split":45.5,"headPivot":[43.5,56.0],"hips":[[31.5,176.0],[55.5,176.0]],"shape":"pear body, round head","w":88.5,"crown":[48.7,20.0]},{"id":"brio","name":"Brio","color":"#D2C878","ink":"#1d1416","scale":1.02,"facing":1,"fills":[{"d":"M 52.93,250.0 C 58.37,250.0 62.83,201.00 60.85,160.91 C 58.87,132.40 88.56,99.15 62.83,65.89 C 82.92,46.29 106.88,27.28 112.81,22.33 C 116.77,18.37 26.20,15.80 32.74,46.29 C 37.09,57.18 46.00,61.93 47.98,65.89 C 24.22,99.15 45.01,132.40 45.01,160.91 C 43.03,201.00 47.49,250.0 52.93,250.0","rule":"nonzero"}],"outline":["M 52.93,250.0 C 58.37,250.0 62.83,201.00 60.85,160.91 C 58.87,132.40 88.56,99.15 62.83,65.89 C 82.92,46.29 106.88,27.28 112.81,22.33 C 116.77,18.37 26.20,15.80 32.74,46.29 C 37.09,57.18 46.00,61.93 47.98,65.89 C 24.22,99.15 45.01,132.40 45.01,160.91 C 43.03,201.00 47.49,250.0 52.93,250.0","M 52.93,250.0 C 49.96,223.27 56.89,209.91 53.92,172.79","M 78.27,38.57 C 79.75,35.10 84.21,34.11 83.71,38.57"],"arms":[{"cls":"armB","pivot":[42.8,77.3],"fill":null,"lines":["M 42.83,77.27 C 9.08,46.88 0.67,85.68 40.95,124.78"],"hand":[16.3,89.1]},{"cls":"armF","pivot":[69.6,81.2],"fill":null,"lines":["M 69.56,81.23 C 97.17,56.38 104.10,88.16 64.71,130.72"],"hand":[90.1,92.2]}],"neck":65.9,"hip":160.9,"split":52.9,"headPivot":[54.9,67.9],"hips":[[49.0,160.9],[56.9,160.9]],"shape":"broad shoulders, long beak","w":126.9,"crown":[94.6,20.0]},{"id":"fern","name":"Fern","color":"#78C6D2","ink":"#1d1416","scale":1.0,"facing":-1,"fills":[{"d":"M 51.76,249.99 C 57.21,249.99 58.69,202.08 56.71,162.87 C 72.55,132.57 65.62,97.23 69.58,61.88 C 71.56,57.92 79.48,53.96 83.44,44.06 C 89.38,16.34 10.18,18.32 14.14,22.28 C 20.08,27.23 40.38,44.06 57.70,61.88 C 47.80,97.23 44.83,132.57 38.89,162.87 C 36.91,202.08 46.32,250.0 51.76,249.99","rule":"nonzero"}],"outline":["M 51.76,249.99 C 57.21,249.99 58.69,202.08 56.71,162.87 C 72.55,132.57 65.62,97.23 69.58,61.88 C 71.56,57.92 79.48,53.96 83.44,44.06 C 89.38,16.34 10.18,18.32 14.14,22.28 C 20.08,27.23 40.38,44.06 57.70,61.88 C 47.80,97.23 44.83,132.57 38.89,162.87 C 36.91,202.08 46.32,250.0 51.76,249.99","M 51.76,249.99 C 48.79,223.86 55.72,210.79 52.75,174.75","M 38.40,37.13 C 39.88,33.67 44.34,32.68 43.84,37.13","M 67.60,67.82 C 68.00,102.28 50.47,137.62 49.58,158.91"],"arms":[{"cls":"armB","pivot":[66.7,74.0],"fill":null,"lines":["M 66.71,73.96 C 70.67,90.20 80.18,117.23 74.04,128.02"],"hand":[74.9,126.0]},{"cls":"armF","pivot":[55.3,77.9],"fill":null,"lines":["M 55.33,77.92 C 30.77,55.84 24.63,84.06 46.02,130.40"],"hand":[39.1,113.3]}],"neck":61.9,"hip":162.9,"split":51.8,"headPivot":[63.6,63.9],"hips":[[43.4,162.9],[52.3,162.9]],"shape":"leaning S-curve, beak back","w":97.8,"crown":[29.6,20.0]},{"id":"tally","name":"Tally","color":"#994242","ink":"#1d1416","scale":0.72,"facing":1,"fills":[{"d":"M 52.39,250.0 C 61.22,250.0 75.47,220.19 72.46,195.80 C 98.56,154.85 75.47,107.08 61.42,59.31 C 79.49,59.31 97.55,51.28 97.55,37.23 C 99.56,22.18 83.10,19.17 52.39,20.17 C 18.07,21.17 27.10,45.26 43.36,59.31 C 31.32,107.08 10.24,154.85 32.32,195.80 C 29.31,220.19 43.56,250.0 52.39,250.0","rule":"nonzero"}],"outline":["M 52.39,250.0 C 61.22,250.0 75.47,220.19 72.46,195.80 C 98.56,154.85 75.47,107.08 61.42,59.31 C 79.49,59.31 97.55,51.28 97.55,37.23 C 99.56,22.18 83.10,19.17 52.39,20.17 C 18.07,21.17 27.10,45.26 43.36,59.31 C 31.32,107.08 10.24,154.85 32.32,195.80 C 29.31,220.19 43.56,250.0 52.39,250.0","M 52.39,250.0 C 49.38,233.74 56.41,225.61 53.39,207.84","M 62.03,38.23 C 63.53,34.72 68.05,33.72 67.55,38.23"],"arms":[{"cls":"armB","pivot":[40.6,75.7],"fill":null,"lines":["M 40.55,75.67 C 12.55,50.48 5.52,82.69 25.09,143.91"],"hand":[25.1,143.9]},{"cls":"armF","pivot":[66.2,79.7],"fill":null,"lines":["M 66.24,79.68 C 70.26,94.04 78.18,118.02 72.76,127.66"],"hand":[73.6,125.9]}],"neck":59.3,"hip":195.8,"split":52.4,"headPivot":[52.4,61.3],"hips":[[42.4,195.8],[62.4,195.8]],"shape":"short and round, flat cap","w":111.7,"crown":[62.0,20.0]},{"id":"rook","name":"Rook","color":"#57A15E","ink":"#1d1416","scale":0.95,"facing":1,"fills":[{"d":"M 42.88,249.99 C 50.66,249.99 59.04,206.67 55.00,171.22 C 89.34,139.10 83.28,101.63 63.08,64.16 C 179.23,20.02 -7.50,-7.84 45.91,64.16 C 31.78,101.63 22.69,139.10 26.73,171.22 C 22.69,206.67 35.11,249.99 42.88,249.99","rule":"nonzero"}],"outline":["M 42.88,249.99 C 50.66,249.99 59.04,206.67 55.00,171.22 C 89.34,139.10 83.28,101.63 63.08,64.16 C 179.23,20.02 -7.50,-7.84 45.91,64.16 C 31.78,101.63 22.69,139.10 26.73,171.22 C 22.69,206.67 35.11,249.99 42.88,249.99","M 42.88,249.99 C 39.85,226.36 46.92,214.54 43.89,183.34","M 74.70,37.29 C 76.21,33.76 80.76,32.75 80.25,37.29"],"arms":[{"cls":"armB","pivot":[42.8,77.0],"fill":null,"lines":["M 42.78,76.99 C 11.47,48.81 3.70,84.86 29.45,130.52"],"hand":[18.9,107.4]},{"cls":"armF","pivot":[69.8,81.0],"fill":"M 69.75,81.03 C 94.80,89.41 92.27,133.85 74.50,136.58 L 66.72,108.80 L 69.75,81.03","lines":["M 69.75,81.03 C 94.80,89.41 92.27,133.85 74.50,136.58"],"hand":[86.2,124.6]}],"neck":64.2,"hip":171.2,"split":42.9,"headPivot":[55.0,66.2],"hips":[[33.8,171.2],[47.9,171.2]],"shape":"hunched, big belly, hood","w":115.9,"crown":[68.9,20.0]},{"id":"juno","name":"Juno","color":"#D9D9D9","ink":"#1d1416","scale":1.0,"facing":1,"fills":[{"d":"M 47.68,250.0 C 57.58,250.0 71.68,204.9 63.68,168.0 C 49.68,136.2 72.68,99.10 54.68,62.00 C 69.38,47.30 72.78,32.60 70.78,20.00 C 66.78,32.60 47.68,38.90 45.68,37.60 C 41.68,28.40 25.48,23.00 22.48,25.00 C 19.48,41.80 36.68,49.40 40.68,62.00 C 22.68,99.10 45.68,136.2 31.68,168.0 C 23.68,204.9 37.78,249.99 47.68,250.00","rule":"nonzero"}],"outline":["M 47.68,250.0 C 57.58,250.0 71.68,204.9 63.68,168.0 C 49.68,136.2 72.68,99.10 54.68,62.00 C 69.38,47.30 72.78,32.60 70.78,20.00 C 66.78,32.60 47.68,38.90 45.68,37.60 C 41.68,28.40 25.48,23.00 22.48,25.00 C 19.48,41.80 36.68,49.40 40.68,62.00 C 22.68,99.10 45.68,136.2 31.68,168.0 C 23.68,204.9 37.78,249.99 47.68,250.00","M 47.68,250.0 C 44.68,225.4 51.68,213.1 48.68,180.00","M 53.08,44.10 C 54.58,40.60 59.08,39.60 58.58,44.10"],"arms":[{"cls":"armB","pivot":[37.6,74.7],"fill":null,"lines":["M 37.58,74.70 C 9.68,49.60 2.78,81.70 37.58,127.70"],"hand":[17.0,91.5]},{"cls":"armF","pivot":[58.6,78.7],"fill":null,"lines":["M 58.58,78.70 C 86.48,53.60 93.38,85.70 57.28,133.70"],"hand":[78.8,95.6]}],"neck":62.0,"hip":168.0,"split":47.7,"headPivot":[47.7,64.0],"hips":[[39.7,168.0],[55.7,168.0]],"shape":"hourglass, two-point head","w":96.0,"crown":[70.8,20.1]},{"id":"mott","name":"Mott","color":"#7886D2","ink":"#1d1416","scale":0.9,"facing":1,"fills":[{"d":"M 50.74,249.99 C 62.89,249.99 78.85,211.36 76.84,179.74 C 86.87,142.41 84.87,98.85 62.79,55.30 C 79.05,55.30 95.30,48.07 95.30,35.43 C 97.31,22.18 82.26,19.17 50.74,20.17 C 15.92,21.18 24.05,42.65 38.70,55.30 C 16.62,98.85 14.62,142.41 24.65,179.74 C 22.64,211.36 38.60,250.0 50.74,250.0","rule":"nonzero"}],"outline":["M 50.74,249.99 C 62.89,249.99 78.85,211.36 76.84,179.74 C 86.87,142.41 84.87,98.85 62.79,55.30 C 79.05,55.30 95.30,48.07 95.30,35.43 C 97.31,22.18 82.26,19.17 50.74,20.17 C 15.92,21.18 24.05,42.65 38.70,55.30 C 16.62,98.85 14.62,142.41 24.65,179.74 C 22.64,211.36 38.60,250.0 50.74,250.0","M 50.74,249.99 C 47.73,228.92 54.76,218.38 51.75,191.79","M 59.07,36.43 C 60.58,32.92 65.10,31.91 64.59,36.43"],"arms":[{"cls":"armB","pivot":[33.4,70.3],"fill":"M 33.38,70.25 C 8.49,79.59 11.00,129.36 21.84,132.47 L 36.39,101.36 L 33.38,70.25","lines":["M 33.38,70.25 C 8.49,79.59 11.00,129.36 21.84,132.47"],"hand":[16.3,125.3]},{"cls":"armF","pivot":[69.6,74.3],"fill":null,"lines":["M 69.61,74.27 C 94.50,51.89 100.72,80.49 80.65,138.50"],"hand":[80.6,138.5]}],"neck":55.3,"hip":179.7,"split":50.7,"headPivot":[50.7,57.3],"hips":[[37.7,179.7],[63.8,179.7]],"shape":"wide block, flat cap","w":109.5,"crown":[60.8,20.0]},{"id":"lark","name":"Lark","color":"#D2A478","ink":"#1d1416","scale":1.06,"facing":1,"fills":[{"d":"M 33.13,250.0 C 39.67,250.0 47.00,209.67 44.03,176.67 C 63.85,138.03 33.13,92.94 31.15,47.86 C 41.55,36.27 50.97,27.05 56.91,22.10 C 60.88,18.13 10.34,18.23 14.21,36.27 C 16.78,42.71 21.24,43.90 23.22,47.86 C 22.23,92.94 10.34,138.03 18.27,176.67 C 15.30,209.67 26.59,250.0 33.13,250.0","rule":"nonzero"}],"outline":["M 33.13,250.0 C 39.67,250.0 47.00,209.67 44.03,176.67 C 63.85,138.03 33.13,92.94 31.15,47.86 C 41.55,36.27 50.97,27.05 56.91,22.10 C 60.88,18.13 10.34,18.23 14.21,36.27 C 16.78,42.71 21.24,43.90 23.22,47.86 C 22.23,92.94 10.34,138.03 18.27,176.67 C 15.30,209.67 26.59,250.0 33.13,250.0","M 33.13,250.0 C 30.16,228.00 37.09,217.00 34.12,188.56","M 37.59,32.11 C 39.08,28.64 43.54,27.65 43.04,32.11"],"arms":[{"cls":"armB","pivot":[24.4,63.3],"fill":null,"lines":["M 24.41,63.32 C 20.45,77.49 12.52,101.17 17.97,110.58"],"hand":[17.1,108.7]},{"cls":"armF","pivot":[31.8,67.3],"fill":null,"lines":["M 31.84,67.28 C 53.34,47.96 58.70,72.63 47.80,133.67"],"hand":[47.8,133.7]}],"neck":47.9,"hip":176.7,"split":33.1,"headPivot":[27.2,49.8],"hips":[[24.7,176.7],[37.6,176.7]],"shape":"long neck, short body, small beak","w":71.1,"crown":[47.7,20.0]},{"id":"opal","name":"Opal","color":"#78C6D2","ink":"#1d1416","scale":0.8,"facing":1,"fills":[{"d":"M 49.54,250.0 C 55.04,250.0 61.54,217.0 61.54,190.0 C 91.54,156.4 69.54,117.2 59.54,78.0 C 103.04,69.3 101.74,20.0 58.24,20.0 C 17.64,20.0 -1.05,66.4 39.54,78.0 C 29.54,117.2 7.54,156.4 37.54,190.0 C 37.54,217.0 44.04,250.0 49.54,250.0","rule":"nonzero"}],"outline":["M 49.54,250.0 C 55.04,250.0 61.54,217.0 61.54,190.0 C 91.54,156.4 69.54,117.2 59.54,78.0 C 103.04,69.3 101.74,20.0 58.24,20.0 C 17.64,20.0 -1.05,66.4 39.54,78.0 C 29.54,117.2 7.54,156.4 37.54,190.0 C 37.54,217.0 44.04,250.0 49.54,250.0","M 49.54,250.0 C 46.54,232.0 53.54,223.0 50.54,202.0","M 61.04,47.1 C 62.54,43.6 67.04,42.6 66.54,47.1"],"arms":[{"cls":"armB","pivot":[37.3,91.4],"fill":null,"lines":["M 37.34,91.4 C 12.54,69.1 6.34,97.6 24.34,147.4"],"hand":[23.4,144.8]},{"cls":"armF","pivot":[63.0,95.4],"fill":null,"lines":["M 63.04,95.4 C 67.04,111.8 76.64,139.1 70.44,150.0"],"hand":[71.4,148.0]}],"neck":78.0,"hip":190.0,"split":49.5,"headPivot":[49.5,80.0],"hips":[[43.5,190.0],[55.5,190.0]],"shape":"teardrop body, big round head","w":105.5,"crown":[58.3,20.0]},{"id":"pip","name":"Pip","color":"#D2C878","ink":"#1d1416","scale":0.68,"facing":-1,"fills":[{"d":"M 45.86,249.99 C 50.22,249.99 53.79,203.16 52.80,164.84 C 58.74,133.35 56.76,96.62 52.80,59.88 C 54.78,55.92 62.20,52.36 65.96,42.95 C 71.61,16.61 10.22,18.29 14.18,22.26 C 20.12,27.21 31.11,42.95 42.89,59.88 C 36.95,96.62 34.97,133.35 38.93,164.84 C 37.94,203.16 41.51,249.99 45.86,249.99","rule":"nonzero"}],"outline":["M 45.86,249.99 C 50.22,249.99 53.79,203.16 52.80,164.84 C 58.74,133.35 56.76,96.62 52.80,59.88 C 54.78,55.92 62.20,52.36 65.96,42.95 C 71.61,16.61 10.22,18.29 14.18,22.26 C 20.12,27.21 31.11,42.95 42.89,59.88 C 36.95,96.62 34.97,133.35 38.93,164.84 C 37.94,203.16 41.51,249.99 45.86,249.99","M 45.86,249.99 C 42.89,224.45 49.83,211.68 46.85,176.72","M 29.72,36.41 C 31.21,32.95 35.67,31.96 35.17,36.41"],"arms":[{"cls":"armB","pivot":[52.2,72.5],"fill":null,"lines":["M 52.20,72.46 C 73.69,53.15 79.04,77.80 54.58,124.94"],"hand":[65.8,99.5]},{"cls":"armF","pivot":[42.3,76.4],"fill":null,"lines":["M 42.30,76.42 C 38.34,90.58 30.52,114.24 35.86,123.75"],"hand":[35.1,122.0]}],"neck":59.9,"hip":164.8,"split":45.9,"headPivot":[47.8,61.9],"hips":[[42.4,164.8],[49.3,164.8]],"shape":"small and skinny, short beak back","w":84.7,"crown":[25.6,20.0]}];

var PALETTE = ['#994242', '#D2A478', '#57A15E', '#D9D9D9', '#D2C878', '#78C6D2', '#7886D2', '#C978D2'];
var INK = '#1d1416';
var ACTIVITIES = {
  walk: 'Walk', carry: 'Carry a plank', idle: 'Idle', wave: 'Wave', hop: 'Hop', rehearse: 'Rehearse',
  climb: 'Climb', raise: 'Hands up', squat: 'Squat', sit: 'Sit', write: 'Write'
};
var PROPS = {
  sit: { director: "Director's chair", stool: 'Stool', folding: 'Rehearsal chair' },
  write: { pencil: 'Pencil', pen: 'Pen', marker: 'Marker' }
};
var TRAVEL = ['walk', 'carry'];
var IN_PLACE = ['idle', 'wave', 'hop', 'rehearse', 'climb', 'raise', 'squat', 'sit', 'write'];

function n(v) { return (+v).toFixed(1); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function byId(id) { for (var i = 0; i < RIG.length; i++) if (RIG[i].id === id) return RIG[i]; throw new Error('Troupe: unknown character "' + id + '"'); }

/* ---------- props (drawn in figure coordinates) ---------- */
function beam(d, col, w) {
  w = w || 5;
  return '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 4) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
         '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
}
function ladder(x) {
  var l = x - 24, r = x + 24, s = '<g class="tr-ladder">';
  for (var y = 238, i = 0; y > -40; y -= 30, i++) s += beam('M' + n(l + 1) + ' ' + y + 'Q' + n(x) + ' ' + (y + (i % 2 ? 3 : -2)) + ' ' + n(r - 1) + ' ' + (y - 1), '#D2A478', 4);
  return s + beam('M' + n(l) + ' 256C' + n(l + 3) + ' 160 ' + n(l - 3) + ' 60 ' + n(l + 2) + ' -44', '#D2A478', 6) +
             beam('M' + n(r) + ' 256C' + n(r - 3) + ' 150 ' + n(r + 3) + ' 50 ' + n(r - 1) + ' -44', '#D2A478', 6) + '</g>';
}
function chair(kind, x, sy, f) {
  var b = x - f * 36, fr = x + f * 34, G = 252, lo = Math.min(b, fr), wd = Math.abs(fr - b);
  if (kind === 'stool') return beam('M' + n(x - 20) + ' ' + n(sy + 8) + 'L' + n(x - 28) + ' ' + G, '#D2A478') + beam('M' + n(x + 20) + ' ' + n(sy + 8) + 'L' + n(x + 28) + ' ' + G, '#D2A478') +
    beam('M' + n(x - 24) + ' ' + n(sy + (G - sy) * .62) + 'Q' + n(x) + ' ' + n(sy + (G - sy) * .62 + 4) + ' ' + n(x + 24) + ' ' + n(sy + (G - sy) * .62), '#D2A478', 3.5) +
    '<ellipse cx="' + n(x) + '" cy="' + n(sy + 4) + '" rx="38" ry="9" fill="#D2C878" stroke="' + INK + '" stroke-width="3"/>';
  if (kind === 'director') return beam('M' + n(b) + ' ' + G + 'L' + n(fr) + ' ' + n(sy + 6), '#D2A478') + beam('M' + n(fr) + ' ' + G + 'L' + n(b) + ' ' + n(sy + 6), '#D2A478') +
    beam('M' + n(b) + ' ' + n(sy + 6) + 'L' + n(b - f * 6) + ' ' + n(sy - 80), '#D2A478') + beam('M' + n(b - f * 3) + ' ' + n(sy - 28) + 'L' + n(fr + f * 4) + ' ' + n(sy - 25), '#D2A478', 4) +
    '<rect x="' + n(lo - 4) + '" y="' + n(sy) + '" width="' + n(wd + 8) + '" height="8" rx="3" fill="#994242" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="' + n(b - f * 5 - 7) + '" y="' + n(sy - 78) + '" width="14" height="36" rx="4" fill="#994242" stroke="' + INK + '" stroke-width="3"/>';
  return beam('M' + n(b) + ' ' + G + 'C' + n(b) + ' ' + n(sy + 20) + ' ' + n(b - f * 2) + ' ' + n(sy - 30) + ' ' + n(b - f * 8) + ' ' + n(sy - 82), '#D9D9D9') +
    beam('M' + n(fr) + ' ' + G + 'L' + n(fr - f * 2) + ' ' + n(sy + 6), '#D9D9D9') + beam('M' + n(b + f * 2) + ' ' + (G - 26) + 'L' + n(fr - f) + ' ' + (G - 26), '#D9D9D9', 3.5) +
    beam('M' + n(b - f * 4) + ' ' + n(sy - 44) + 'L' + n(b - f * 7) + ' ' + n(sy - 74), '#7886D2', 10) +
    '<rect x="' + n(lo - 5) + '" y="' + n(sy) + '" width="' + n(wd + 10) + '" height="9" rx="4" fill="#7886D2" stroke="' + INK + '" stroke-width="3"/>';
}
var PENS = {
  pencil: '<rect x="-9" y="-3" width="6" height="6" rx="2" fill="#C978D2" stroke="' + INK + '" stroke-width="2"/><rect x="-3" y="-3" width="3" height="6" fill="#D9D9D9" stroke="' + INK + '" stroke-width="2"/><rect x="0" y="-3" width="22" height="6" fill="#D2C878" stroke="' + INK + '" stroke-width="2"/><path d="M22 -3L30 0L22 3Z" fill="#D2A478" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><path d="M27 -1.2L30 0L27 1.2Z" fill="' + INK + '"/>',
  pen: '<rect x="-8" y="-2.5" width="30" height="5" rx="2.5" fill="#7886D2" stroke="' + INK + '" stroke-width="2"/><path d="M-4 -2.5V-5.5H9" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/><path d="M22 -2.5L29 0L22 2.5Z" fill="#D9D9D9" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>',
  marker: '<rect x="-9" y="-4.5" width="9" height="9" rx="3" fill="#994242" stroke="' + INK + '" stroke-width="2"/><rect x="0" y="-4.5" width="19" height="9" rx="2" fill="#D9D9D9" stroke="' + INK + '" stroke-width="2"/><path d="M6 -4.5V4.5" stroke="#994242" stroke-width="3"/><path d="M19 -3.5H24L28 -1V1.5L24 3.5H19Z" fill="#994242" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'
};
function board(X, Y, f) {
  return '<g transform="translate(' + n(X) + ' ' + n(Y) + ') rotate(' + (f * -10) + ')"><rect x="-17" y="-22" width="34" height="44" rx="4" fill="#D2A478" stroke="' + INK + '" stroke-width="3"/><rect x="-13" y="-16" width="26" height="34" fill="#D9D9D9" stroke="' + INK + '" stroke-width="1.5"/><rect x="-7" y="-25" width="14" height="7" rx="2" fill="' + INK + '"/><path class="tr-scrawl" d="M-9 -9h16M-9 -2h18M-9 5h12M-9 12h15" stroke="' + INK + '" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/></g>';
}
function plank(c) {
  var x = c.crown[0], y = c.crown[1];
  return '<rect x="' + n(x - 58) + '" y="' + n(y - 11) + '" width="116" height="10" rx="2" fill="#D2A478" stroke="' + INK + '" stroke-width="3"/><path d="M' + n(x - 40) + ' ' + n(y - 6) + 'h22M' + n(x + 14) + ' ' + n(y - 6) + 'h26" stroke="' + INK + '" stroke-opacity=".45" stroke-width="2"/>';
}

/* ---------- shared clip paths (one hidden <svg> per document) ---------- */
function defsMarkup() {
  var big = 4000;
  return RIG.map(function (c) {
    function r(id, x, y, w, h) { return '<clipPath id="tr-' + c.id + '-' + id + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/></clipPath>'; }
    return r('head', -big, -big, 2 * big, big + c.neck + 3) + r('body', -big, c.neck - 3, 2 * big, c.hip - c.neck + 6) +
           r('legL', -big, c.hip - 3, big + c.split, big) + r('legR', c.split, c.hip - 3, big, big);
  }).join('');
}
function ensureDefs(doc) {
  doc = doc || document;
  if (doc.getElementById('tr-defs')) return;
  var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('id', 'tr-defs'); s.setAttribute('width', '0'); s.setAttribute('height', '0');
  s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute';
  s.innerHTML = '<defs>' + defsMarkup() + '</defs>';
  doc.body.appendChild(s);
}

/* ---------- one figure as an SVG string ---------- */
function figure(id, o) {
  o = o || {};
  var c = typeof id === 'string' ? byId(id) : id;
  var act = o.activity || 'idle', prop = o.prop || '', color = o.color || c.color;
  if (!ACTIVITIES[act]) throw new Error('Troupe: unknown activity "' + act + '"');
  if (PROPS[act] && !PROPS[act][prop]) prop = Object.keys(PROPS[act])[0];
  var fc = c.facing, legH = 250 - c.hip, sq = n(legH * .38), st = n(legH * .4);
  var hc = [(c.hips[0][0] + c.hips[1][0]) / 2, c.hip];
  var behind = '', brd = '', pen = '';
  if (act === 'climb') behind = ladder(hc[0]);
  if (act === 'sit') behind = chair(prop, hc[0], c.hip + +st + 1, fc);
  if (act === 'write') {
    var aF = c.arms.filter(function (a) { return a.cls === 'armF'; })[0];
    var px = aF.pivot[0], py = aF.pivot[1], hx = aF.hand[0], hy = aF.hand[1], th = Math.atan2(hy - py, hx - px);
    var tx = hx + Math.cos(th) * 26 - px, ty = hy + Math.sin(th) * 26 - py, A = fc * -38 * Math.PI / 180;
    brd = board(px + tx * Math.cos(A) - ty * Math.sin(A) + fc * 8, py + tx * Math.sin(A) + ty * Math.cos(A) + 10, fc);
    pen = '<g transform="translate(' + n(hx) + ' ' + n(hy) + ') rotate(' + n(th * 180 / Math.PI) + ')">' + PENS[prop] + '</g>';
  }
  function G(cls, org, inner, extra) { return '<g class="' + cls + '" style="transform-origin:' + org[0] + 'px ' + org[1] + 'px' + (extra || '') + '">' + inner + '</g>'; }
  function line(d) { return '<path d="' + d + '" fill="none" stroke="var(--tr-ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function art(p) {
    return '<g class="tr-k-' + p + '" clip-path="url(#tr-' + c.id + '-' + p + ')">' +
      c.fills.map(function (f) { return '<path class="tr-f" d="' + f.d + '" fill="var(--tr-body)" fill-rule="' + f.rule + '"/>'; }).join('') +
      c.outline.map(line).join('') + '</g>';
  }
  var arms = c.arms.map(function (a) {
    return G('tr-arm tr-' + a.cls, a.pivot, (a.fill ? '<path class="tr-f" d="' + a.fill + '" fill="var(--tr-body)"/>' : '') + a.lines.map(line).join('') + (a.cls === 'armF' ? pen : ''),
      a.pivot[0] < hc[0] ? '' : ';--tr-wd:-1');
  }).join('');
  var h = o.height ? 'height:' + o.height + 'px;' : '';
  var label = o.label || (c.name + ', ' + ACTIVITIES[act].toLowerCase());
  return '<svg class="tr-fig tr-a-' + act + '" viewBox="0 0 ' + c.w + ' 262" role="img" aria-label="' + label + '" data-troupe="' + c.id + '" ' +
    'style="' + h + '--tr-body:' + color + ';--tr-ink:' + c.ink + ';--tr-fc:' + fc + ';--tr-sq:' + sq + 'px;--tr-st:' + st + 'px' + (o.flip ? ';transform:scaleX(-1)' : '') + '">' +
    behind + G('tr-root', [c.w / 2, 250],
      G('tr-legs', [c.split, 250], G('tr-lap', hc, G('tr-legL', c.hips[0], art('legL')) + G('tr-legR', c.hips[1], art('legR')))) +
      G('tr-body', hc, art('body') + brd + arms + G('tr-head', c.headPivot, art('head') + (act === 'carry' ? G('tr-prop', c.crown, plank(c)) : '')))) +
    '</svg>';
}

/* ---------- random routes and stages ---------- */
function mount(opts) {
  opts = opts || {};
  var doc = opts.document || document, root = opts.root || doc;
  var cfg = {
    chance: opts.chance == null ? 1 : opts.chance,          // probability the troupe shows on this load
    walkers: opts.walkers == null ? 2 : opts.walkers,        // routes used at once (1 on narrow screens)
    actorsPerStage: opts.actorsPerStage == null ? 3 : opts.actorsPerStage,
    characters: opts.characters || RIG.map(function (c) { return c.id; }),
    travel: opts.travel || TRAVEL,
    inPlace: opts.inPlace || IN_PLACE,
    randomColors: opts.randomColors !== false,
    narrow: opts.narrow || 600,
    onCast: opts.onCast || null                              // callback(list of {where, id, activity, prop, direction})
  };
  ensureDefs(doc);
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target.classList.toggle('tr-paused', !e.isIntersecting); });
  });
  var watched = [];

  function cast() {
    clear();
    if (Math.random() >= cfg.chance) return [];
    var log = [], pool = shuffle(cfg.characters);
    var lanes = shuffle([].slice.call(root.querySelectorAll('[data-troupe-lane]')));
    var max = (doc.defaultView.innerWidth < cfg.narrow) ? Math.min(1, cfg.walkers) : cfg.walkers;
    lanes.slice(0, max).forEach(function (lane) {
      var c = byId(pool.shift()); if (!c) return;
      var rtl = Math.random() < .5, act = pick(cfg.travel);
      var size = +(lane.getAttribute('data-troupe-size') || 80);
      var dur = rnd(16, 26), el = doc.createElement('div');
      el.className = 'tr-walker' + (rtl ? ' tr-rtl' : '');
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = '--tr-h:' + Math.round(size * c.scale * rnd(.94, 1.06)) + 'px;--tr-dur:' + dur.toFixed(1) + 's;--tr-delay:-' + rnd(0, dur).toFixed(1) + 's;--tr-rest:' + Math.round(rnd(15, 70)) + '%';
      el.innerHTML = figure(c, { activity: act, flip: rtl ? c.facing === 1 : c.facing === -1, color: cfg.randomColors ? pick(PALETTE) : c.color });
      lane.appendChild(el);
      log.push({ where: lane.getAttribute('data-troupe-lane'), id: c.id, activity: act, direction: rtl ? 'rtl' : 'ltr' });
    });
    [].slice.call(root.querySelectorAll('[data-troupe-stage]')).forEach(function (stage) {
      var k = Math.min(cfg.actorsPerStage, pool.length), size = +(stage.getAttribute('data-troupe-size') || 160);
      var acts = shuffle(cfg.inPlace.concat(cfg.inPlace)).slice(0, k);
      for (var i = 0; i < k; i++) {
        var c = byId(pool.shift()), act = acts[i], prop = PROPS[act] ? pick(Object.keys(PROPS[act])) : '';
        var el = doc.createElement('div');
        el.className = 'tr-actor'; el.setAttribute('aria-hidden', 'true');
        var slot = (i + .5) / k * 100;                       // even slots, nudged a little
        el.style.cssText = 'left:calc(' + (slot + rnd(-6, 6)).toFixed(1) + '% - ' + Math.round(size * .25) + 'px);--tr-h:' + Math.round(size * c.scale) + 'px';
        el.innerHTML = figure(c, { activity: act, prop: prop, flip: Math.random() < .4, color: cfg.randomColors ? pick(PALETTE) : c.color });
        stage.appendChild(el);
        log.push({ where: 'stage', id: c.id, activity: act, prop: prop || null });
      }
    });
    [].slice.call(root.querySelectorAll('[data-troupe-lane],[data-troupe-stage]')).forEach(function (el) {
      var target = el.hasAttribute('data-troupe-stage') ? el : el.parentElement;
      io.observe(target); watched.push(target);
    });
    if (cfg.onCast) cfg.onCast(log);
    return log;
  }
  function clear() {
    [].slice.call(root.querySelectorAll('.tr-walker,.tr-actor')).forEach(function (el) { el.remove(); });
    watched.forEach(function (el) { io.unobserve(el); el.classList.remove('tr-paused'); }); watched = [];
  }
  var first = cast();
  return { reshuffle: cast, destroy: function () { clear(); io.disconnect(); }, lastCast: first };
}

var Troupe = {
  version: '1.0.0', characters: RIG, palette: PALETTE, activities: ACTIVITIES, props: PROPS,
  travelActivities: TRAVEL, inPlaceActivities: IN_PLACE,
  figure: figure, mount: mount, ensureDefs: ensureDefs, defsMarkup: defsMarkup,
  propSvg: {
    ladder: function () { return '<svg viewBox="-10 -56 140 322" xmlns="http://www.w3.org/2000/svg">' + ladder(60) + '</svg>'; },
    chair: function (kind) { return '<svg viewBox="-6 92 150 166" xmlns="http://www.w3.org/2000/svg">' + chair(kind, 72, 170, 1) + '</svg>'; },
    pen: function (kind) { return '<svg viewBox="-16 -22 52 44" xmlns="http://www.w3.org/2000/svg">' + PENS[kind] + '</svg>'; },
    clipboard: function () { return '<svg viewBox="-34 -36 68 72" xmlns="http://www.w3.org/2000/svg">' + board(0, 0, 1) + '</svg>'; }
  }
};

return Troupe;
});
