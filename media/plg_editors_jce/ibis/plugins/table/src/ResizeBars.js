/**
 * Copyright (c) 2009–2026 Ryan Demmer. All rights reserved.
 * Copyright (c) Moxiecode Systems AB. All rights reserved.
 * Copyright (c) 1999–2017 Ephox Corp. All rights reserved.
 * @note    Forked or includes code from TinyMCE 3.x/4.x/5.x (originally under LGPL 2.1) and relicensed under GPL v2+ per LGPL 2.1 § 3.
 * Licensed under the GNU General Public License version 2 or later (GPL v2+):
 * https://www.gnu.org/licenses/gpl-2.0.html
 */

// Column and row resizing via bars drawn over the table borders, ported from wren

var each = ibis.each, VK = ibis.VK;

function map(items, fn) {
    var out = [];

    for (var i = 0; i < items.length; i++) {
        out.push(fn(items[i], i));
    }

    return out;
}

export function ResizeBars(editor) {
    var RESIZE_BAR_CLASS = 'mce-resize-bar',
        RESIZE_BAR_ROW_CLASS = 'mce-resize-bar-row',
        RESIZE_BAR_ROW_CURSOR_STYLE = 'row-resize',
        RESIZE_BAR_ROW_DATA_ATTRIBUTE = 'data-row',
        RESIZE_BAR_ROW_DATA_INITIAL_TOP_ATTRIBUTE = 'data-initial-top',
        RESIZE_BAR_COL_CLASS = 'mce-resize-bar-col',
        RESIZE_BAR_COL_CURSOR_STYLE = 'col-resize',
        RESIZE_BAR_COL_DATA_ATTRIBUTE = 'data-col',
        RESIZE_BAR_COL_DATA_INITIAL_LEFT_ATTRIBUTE = 'data-initial-left',
        RESIZE_BAR_THICKNESS = 4,
        RESIZE_MINIMUM_WIDTH = 10,
        RESIZE_MINIMUM_HEIGHT = 10,
        RESIZE_BAR_DRAGGING_CLASS = 'mce-resize-bar-dragging';

    var percentageBasedSizeRegex = /(\d+(\.\d+)?%)/,
        pixelBasedSizeRegex = /px|em/;

    var hoverTable, delayDrop, dragging, blockerElement, dragBar, lastX, lastY;

    // whole pixels, percentages to 2 decimal places
    function formatSize(value, unit) {
        value = unit === '%' ? Math.round(value * 100) / 100 : Math.round(value);

        return value + unit;
    }

    function getTopEdge(index, row) {
        return {
            index: index,
            y: editor.dom.getPos(row).y
        };
    }

    function getBottomEdge(index, row) {
        return {
            index: index,
            y: editor.dom.getPos(row).y + row.offsetHeight
        };
    }

    function getLeftEdge(index, cell) {
        return {
            index: index,
            x: editor.dom.getPos(cell).x
        };
    }

    function getRightEdge(index, cell) {
        return {
            index: index,
            x: editor.dom.getPos(cell).x + cell.offsetWidth
        };
    }

    function isRtl() {
        return editor.getBody().dir === 'rtl';
    }

    function getBody() {
        return editor.getBody();
    }

    function getInnerEdge(index, cell) {
        return isRtl() ? getRightEdge(index, cell) : getLeftEdge(index, cell);
    }

    function getOuterEdge(index, cell) {
        return isRtl() ? getLeftEdge(index, cell) : getRightEdge(index, cell);
    }

    function getComputedStyleSize(element, property) {
        return parseInt(editor.dom.getStyle(element, property, true), 10);
    }

    function getPercentageWidthFallback(element, table) {
        return getComputedStyleSize(element, 'width') / getComputedStyleSize(table, 'width') * 100;
    }

    function getCurrentTablePercentWidth(table) {
        return getComputedStyleSize(table, 'width') / getComputedStyleSize(table.parentNode, 'width') * 100;
    }

    function getCellPercentDelta(table, delta) {
        return delta / getComputedStyleSize(table, 'width') * 100;
    }

    function getTablePercentDelta(table, delta) {
        return delta / getComputedStyleSize(table.parentNode, 'width') * 100;
    }

    // Border positions to draw over, skipping the first (left/right/top) edge
    function findPositions(getInner, getOuter, thingsToMeasure) {
        var positions = [];

        for (var i = 1; i < thingsToMeasure.length; i++) {
            positions.push(getInner(i - 1, thingsToMeasure[i].element));
        }

        positions.push(getOuter(thingsToMeasure.length - 1, thingsToMeasure[thingsToMeasure.length - 1].element));

        return positions;
    }

    function clearBars() {
        each(editor.dom.select('.' + RESIZE_BAR_CLASS, getBody()), function (bar) {
            editor.dom.remove(bar);
        });
    }

    function refreshBars(table) {
        clearBars();
        drawBars(table);
    }

    function generateBar(classToAdd, cursor, left, top, height, width, indexAttr, index) {
        var bar = {
            'data-mce-bogus': 'all',
            'class': RESIZE_BAR_CLASS + ' ' + classToAdd,
            'unselectable': 'on',
            'data-mce-resize': 'false',
            style: 'cursor: ' + cursor + '; ' +
                'margin: 0; ' +
                'padding: 0; ' +
                'position: absolute; ' +
                'left: ' + left + 'px; ' +
                'top: ' + top + 'px; ' +
                'height: ' + height + 'px; ' +
                'width: ' + width + 'px; '
        };

        bar[indexAttr] = index;

        return bar;
    }

    function drawRows(rowPositions, tableWidth, tablePosition) {
        each(rowPositions, function (rowPosition) {
            editor.dom.add(getBody(), 'div', generateBar(RESIZE_BAR_ROW_CLASS, RESIZE_BAR_ROW_CURSOR_STYLE,
                tablePosition.x, rowPosition.y - RESIZE_BAR_THICKNESS / 2, RESIZE_BAR_THICKNESS, tableWidth,
                RESIZE_BAR_ROW_DATA_ATTRIBUTE, rowPosition.index));
        });
    }

    function drawCols(cellPositions, tableHeight, tablePosition) {
        each(cellPositions, function (cellPosition) {
            editor.dom.add(getBody(), 'div', generateBar(RESIZE_BAR_COL_CLASS, RESIZE_BAR_COL_CURSOR_STYLE,
                cellPosition.x - RESIZE_BAR_THICKNESS / 2, tablePosition.y, tableHeight, RESIZE_BAR_THICKNESS,
                RESIZE_BAR_COL_DATA_ATTRIBUTE, cellPosition.index));
        });
    }

    function getSpan(cell, name) {
        return cell.hasAttribute(name) ? parseInt(cell.getAttribute(name), 10) || 1 : 1;
    }

    function getTableDetails(table) {
        return map(table.rows, function (row) {
            return {
                element: row,
                cells: map(row.cells, function (cell) {
                    return {
                        element: cell,
                        rowspan: getSpan(cell, 'rowspan'),
                        colspan: getSpan(cell, 'colspan')
                    };
                })
            };
        });
    }

    function getTableGrid(tableDetails) {
        var access = {}, rows = [], maxRows = 0, maxCols = 0;

        function key(rowIndex, colIndex) {
            return rowIndex + ',' + colIndex;
        }

        function getAt(rowIndex, colIndex) {
            return access[key(rowIndex, colIndex)];
        }

        function getAllCells() {
            var allCells = [];

            each(rows, function (row) {
                allCells = allCells.concat(row.cells);
            });

            return allCells;
        }

        function getAllRows() {
            return rows;
        }

        each(tableDetails, function (row, rowIndex) {
            var currentRow = [];

            each(row.cells, function (cell) {
                var start = 0;

                while (access[key(rowIndex, start)] !== undefined) {
                    start++;
                }

                var current = {
                    element: cell.element,
                    colspan: cell.colspan,
                    rowspan: cell.rowspan,
                    rowIndex: rowIndex,
                    colIndex: start
                };

                for (var i = 0; i < cell.colspan; i++) {
                    for (var j = 0; j < cell.rowspan; j++) {
                        var cr = rowIndex + j, cc = start + i;

                        access[key(cr, cc)] = current;
                        maxRows = Math.max(maxRows, cr + 1);
                        maxCols = Math.max(maxCols, cc + 1);
                    }
                }

                currentRow.push(current);
            });

            rows.push({
                element: row.element,
                cells: currentRow
            });
        });

        return {
            grid: {
                maxRows: maxRows,
                maxCols: maxCols
            },
            getAt: getAt,
            getAllCells: getAllCells,
            getAllRows: getAllRows
        };
    }

    function range(start, end) {
        var r = [];

        for (var i = start; i < end; i++) {
            r.push(i);
        }

        return r;
    }

    // A single (unspanned) representative block, or the fallback if all are spanned
    function decide(getBlock, isSingle, getFallback) {
        var inBlock = getBlock(), singleInBlock;

        for (var i = 0; i < inBlock.length; i++) {
            if (isSingle(inBlock[i])) {
                singleInBlock = inBlock[i];
            }
        }

        return singleInBlock ? singleInBlock : getFallback();
    }

    function getColumnBlocks(tableGrid) {
        var rows = range(0, tableGrid.grid.maxRows);

        return map(range(0, tableGrid.grid.maxCols), function (col) {
            function getBlock() {
                var details = [];

                for (var i = 0; i < rows.length; i++) {
                    var detail = tableGrid.getAt(i, col);

                    if (detail && detail.colIndex === col) {
                        details.push(detail);
                    }
                }

                return details;
            }

            function isSingle(detail) {
                return detail.colspan === 1;
            }

            function getFallback() {
                for (var i = 0; i < rows.length; i++) {
                    var item = tableGrid.getAt(i, col);

                    if (item) {
                        return item;
                    }
                }

                return null;
            }

            return decide(getBlock, isSingle, getFallback);
        });
    }

    function getRowBlocks(tableGrid) {
        var cols = range(0, tableGrid.grid.maxCols);

        return map(range(0, tableGrid.grid.maxRows), function (row) {
            function getBlock() {
                var details = [];

                for (var i = 0; i < cols.length; i++) {
                    var detail = tableGrid.getAt(row, i);

                    if (detail && detail.rowIndex === row) {
                        details.push(detail);
                    }
                }

                return details;
            }

            function isSingle(detail) {
                return detail.rowspan === 1;
            }

            function getFallback() {
                return tableGrid.getAt(row, 0);
            }

            return decide(getBlock, isSingle, getFallback);
        });
    }

    function drawBars(table) {
        var tableGrid = getTableGrid(getTableDetails(table));
        var rows = getRowBlocks(tableGrid), cols = getColumnBlocks(tableGrid);

        var tablePosition = editor.dom.getPos(table);
        var rowPositions = rows.length > 0 ? findPositions(getTopEdge, getBottomEdge, rows) : [];
        var colPositions = cols.length > 0 ? findPositions(getInnerEdge, getOuterEdge, cols) : [];

        drawRows(rowPositions, table.offsetWidth, tablePosition);
        drawCols(colPositions, table.offsetHeight, tablePosition);
    }

    // Deduce the size of a spanned column/row from the neighbouring edges
    function deduceSize(deducables, index) {
        if (index < 0 || index >= deducables.length - 1) {
            return '';
        }

        var current = deducables[index], next = deducables[index + 1], i;

        if (current) {
            current = { value: current, delta: 0 };
        } else {
            var reversedUpToIndex = deducables.slice(0, index).reverse();

            for (i = 0; i < reversedUpToIndex.length; i++) {
                if (reversedUpToIndex[i]) {
                    current = { value: reversedUpToIndex[i], delta: i + 1 };
                }
            }
        }

        if (next) {
            next = { value: next, delta: 1 };
        } else {
            var rest = deducables.slice(index + 1);

            for (i = 0; i < rest.length; i++) {
                if (rest[i]) {
                    next = { value: rest[i], delta: i + 1 };
                }
            }
        }

        if (!current || !next) {
            return '';
        }

        return Math.abs(next.value - current.value) / (next.delta - current.delta);
    }

    function getStyleOrAttrib(element, property) {
        return editor.dom.getStyle(element, property) || editor.dom.getAttrib(element, property) || editor.dom.getStyle(element, property, true);
    }

    function isPercentageBasedSize(size) {
        return percentageBasedSizeRegex.test(size);
    }

    function isPixelBasedSize(size) {
        return pixelBasedSizeRegex.test(size);
    }

    function getWidth(element, isPercentageBased, table) {
        var widthString = getStyleOrAttrib(element, 'width');
        var widthNumber = parseInt(widthString, 10);

        // ignore a cell width in a different unit to the table
        if (isPercentageBased && !isPercentageBasedSize(widthString) || !isPercentageBased && !isPixelBasedSize(widthString)) {
            widthNumber = 0;
        }

        if (!isNaN(widthNumber) && widthNumber > 0) {
            return widthNumber;
        }

        return isPercentageBased ? getPercentageWidthFallback(element, table) : getComputedStyleSize(element, 'width');
    }

    function getWidths(tableGrid, isPercentageBased, table) {
        var cols = getColumnBlocks(tableGrid);

        var backups = map(cols, function (col) {
            return getInnerEdge(col.colIndex, col.element).x;
        });

        return map(cols, function (col, i) {
            var width = getSpan(col.element, 'colspan') > 1 ? deduceSize(backups, i) : getWidth(col.element, isPercentageBased, table);

            return width ? width : RESIZE_MINIMUM_WIDTH;
        });
    }

    function getPixelHeight(element) {
        var heightString = getStyleOrAttrib(element, 'height');
        var heightNumber = parseInt(heightString, 10);

        if (isPercentageBasedSize(heightString)) {
            heightNumber = 0;
        }

        return !isNaN(heightNumber) && heightNumber > 0 ? heightNumber : getComputedStyleSize(element, 'height');
    }

    function getPixelHeights(tableGrid) {
        var rows = getRowBlocks(tableGrid);

        var backups = map(rows, function (row) {
            return getTopEdge(row.rowIndex, row.element).y;
        });

        return map(rows, function (row, i) {
            var height = getSpan(row.element, 'rowspan') > 1 ? deduceSize(backups, i) : getPixelHeight(row.element);

            return height ? height : RESIZE_MINIMUM_HEIGHT;
        });
    }

    // How much each column width changes, as pixels or percentages
    function determineDeltas(sizes, column, step, min, isPercentageBased) {
        var result = sizes.slice(0);

        function generateZeros(array) {
            return map(array, function () {
                return 0;
            });
        }

        function onOneColumn() {
            if (isPercentageBased) {
                return [100 - result[0]];
            }

            return [Math.max(min, result[0] + step) - result[0]];
        }

        function onLeftOrMiddle(index, next) {
            var startZeros = generateZeros(result.slice(0, index));
            var endZeros = generateZeros(result.slice(next + 1));

            if (step >= 0) {
                var newNext = Math.max(min, result[next] - step);
                return startZeros.concat([step, newNext - result[next]]).concat(endZeros);
            }

            var newThis = Math.max(min, result[index] + step);
            return startZeros.concat([newThis - result[index], result[index] - newThis]).concat(endZeros);
        }

        function onRight(index) {
            var startZeros = generateZeros(result.slice(0, index));

            if (step >= 0) {
                return startZeros.concat([step]);
            }

            return startZeros.concat([Math.max(min, result[index] + step) - result[index]]);
        }

        if (sizes.length === 0) {
            return [];
        }

        if (sizes.length === 1) {
            return onOneColumn();
        }

        if (column >= 0 && column < sizes.length - 1) {
            return onLeftOrMiddle(column, column + 1);
        }

        if (column === sizes.length - 1) {
            return onRight(column);
        }

        return [];
    }

    function total(start, end, measures) {
        var r = 0;

        for (var i = start; i < end; i++) {
            r += measures[i];
        }

        return r;
    }

    function recalculateWidths(tableGrid, widths) {
        return map(tableGrid.getAllCells(), function (cell) {
            return {
                element: cell.element,
                width: total(cell.colIndex, cell.colIndex + cell.colspan, widths),
                colspan: cell.colspan
            };
        });
    }

    function recalculateCellHeights(tableGrid, heights) {
        return map(tableGrid.getAllCells(), function (cell) {
            return {
                element: cell.element,
                height: total(cell.rowIndex, cell.rowIndex + cell.rowspan, heights),
                rowspan: cell.rowspan
            };
        });
    }

    function recalculateRowHeights(tableGrid, heights) {
        return map(tableGrid.getAllRows(), function (row, i) {
            return {
                element: row.element,
                height: heights[i]
            };
        });
    }

    function transact(fn) {
        editor.undoManager.beforeChange();
        editor.undoManager.add();

        fn();

        editor.undoManager.add();
    }

    function adjustWidth(table, delta, index) {
        var tableGrid = getTableGrid(getTableDetails(table));
        var isLastColumn = index >= tableGrid.grid.maxCols - 1;

        var percentageBased = isPercentageBasedSize(editor.dom.getAttrib(table, 'width')) || isPercentageBasedSize(table.style.width);

        var widths = getWidths(tableGrid, percentageBased, table);
        var step = percentageBased ? getCellPercentDelta(table, delta) : delta;
        var deltas = determineDeltas(widths, index, step, RESIZE_MINIMUM_WIDTH, percentageBased);

        var newWidths = map(deltas, function (value, i) {
            return value + widths[i];
        });

        var newSizes = recalculateWidths(tableGrid, newWidths);
        var unit = percentageBased ? '%' : 'px';
        var newTableWidth;

        if (percentageBased) {
            newTableWidth = getCurrentTablePercentWidth(table) + (isLastColumn ? getTablePercentDelta(table, delta) : 0);
        } else {
            newTableWidth = getComputedStyleSize(table, 'width') + (isLastColumn ? delta : 0);
        }

        transact(function () {
            each(newSizes, function (cell) {
                editor.dom.setStyle(cell.element, 'width', formatSize(cell.width, unit));
                editor.dom.setAttrib(cell.element, 'width', null);
            });

            // a percentage table only changes width when its last column is dragged
            if (isLastColumn || !percentageBased) {
                editor.dom.setStyle(table, 'width', formatSize(newTableWidth, unit));
                editor.dom.setAttrib(table, 'width', null);
            }
        });
    }

    function adjustHeight(table, delta, index) {
        var tableGrid = getTableGrid(getTableDetails(table));
        var heights = getPixelHeights(tableGrid);

        var newHeights = map(heights, function (height, i) {
            return i === index ? Math.max(RESIZE_MINIMUM_HEIGHT, height + delta) : height;
        });

        var newCellSizes = recalculateCellHeights(tableGrid, newHeights);
        var newRowSizes = recalculateRowHeights(tableGrid, newHeights);

        transact(function () {
            each(newRowSizes, function (row) {
                editor.dom.setStyle(row.element, 'height', formatSize(row.height, 'px'));
                editor.dom.setAttrib(row.element, 'height', null);
            });

            each(newCellSizes, function (cell) {
                editor.dom.setStyle(cell.element, 'height', formatSize(cell.height, 'px'));
                editor.dom.setAttrib(cell.element, 'height', null);
            });
        });
    }

    function scheduleDelayedDropEvent() {
        delayDrop = setTimeout(drop, 200);
    }

    function cancelDelayedDropEvent() {
        clearTimeout(delayDrop);
    }

    function getBlockerElement() {
        var blocker = editor.getDoc().createElement('div');

        blocker.setAttribute('style', 'margin: 0; padding: 0; position: fixed; left: 0px; top: 0px; height: 100%; width: 100%; z-index: 10001;');
        blocker.setAttribute('data-mce-bogus', 'all');

        return blocker;
    }

    var dragHandler;

    function onBlockerMouseUp() {
        drop();
    }

    function onBlockerMouseMove(e) {
        cancelDelayedDropEvent();

        if (dragging && dragHandler) {
            dragHandler(e);
        }
    }

    function onBlockerMouseOut() {
        scheduleDelayedDropEvent();
    }

    function drop() {
        cancelDelayedDropEvent();

        if (blockerElement) {
            editor.dom.remove(blockerElement);
        }

        if (!dragging) {
            return;
        }

        editor.dom.removeClass(dragBar, RESIZE_BAR_DRAGGING_CLASS);
        dragging = false;

        var index, delta;

        if (isCol(dragBar)) {
            var initialLeft = parseInt(editor.dom.getAttrib(dragBar, RESIZE_BAR_COL_DATA_INITIAL_LEFT_ATTRIBUTE), 10);
            var newLeft = editor.dom.getPos(dragBar).x;

            index = parseInt(editor.dom.getAttrib(dragBar, RESIZE_BAR_COL_DATA_ATTRIBUTE), 10);
            delta = Math.round(isRtl() ? initialLeft - newLeft : newLeft - initialLeft);

            // a click with no real movement must not add sizes
            if (Math.abs(delta) >= 1) {
                adjustWidth(hoverTable, delta, index);
            }
        } else if (isRow(dragBar)) {
            var initialTop = parseInt(editor.dom.getAttrib(dragBar, RESIZE_BAR_ROW_DATA_INITIAL_TOP_ATTRIBUTE), 10);
            var newTop = editor.dom.getPos(dragBar).y;

            index = parseInt(editor.dom.getAttrib(dragBar, RESIZE_BAR_ROW_DATA_ATTRIBUTE), 10);
            delta = Math.round(newTop - initialTop);

            if (Math.abs(delta) >= 1) {
                adjustHeight(hoverTable, delta, index);
            }
        }

        refreshBars(hoverTable);
        editor.nodeChanged();
    }

    function setupBaseDrag(bar, handler) {
        if (!blockerElement) {
            blockerElement = getBlockerElement();

            editor.dom.bind(blockerElement, 'mouseup', onBlockerMouseUp);
            editor.dom.bind(blockerElement, 'mousemove', onBlockerMouseMove);
            editor.dom.bind(blockerElement, 'mouseout', onBlockerMouseOut);
        }

        dragging = true;
        dragHandler = handler;
        dragBar = bar;

        editor.dom.addClass(bar, RESIZE_BAR_DRAGGING_CLASS);
        getBody().appendChild(blockerElement);
    }

    function isCol(target) {
        return editor.dom.hasClass(target, RESIZE_BAR_COL_CLASS);
    }

    function isRow(target) {
        return editor.dom.hasClass(target, RESIZE_BAR_ROW_CLASS);
    }

    function colDragHandler(e) {
        lastX = lastX !== undefined ? lastX : e.clientX;

        var deltaX = e.clientX - lastX;
        lastX = e.clientX;

        editor.dom.setStyle(dragBar, 'left', editor.dom.getPos(dragBar).x + deltaX + 'px');
    }

    function rowDragHandler(e) {
        lastY = lastY !== undefined ? lastY : e.clientY;

        var deltaY = e.clientY - lastY;
        lastY = e.clientY;

        editor.dom.setStyle(dragBar, 'top', editor.dom.getPos(dragBar).y + deltaY + 'px');
    }

    function mouseDownHandler(e) {
        var target = e.target, body = getBody();

        if (!hoverTable || (!body.contains(hoverTable) && hoverTable !== body)) {
            return;
        }

        if (isCol(target)) {
            e.preventDefault();
            editor.dom.setAttrib(target, RESIZE_BAR_COL_DATA_INITIAL_LEFT_ATTRIBUTE, editor.dom.getPos(target).x);
            lastX = undefined;
            setupBaseDrag(target, colDragHandler);
        } else if (isRow(target)) {
            e.preventDefault();
            editor.dom.setAttrib(target, RESIZE_BAR_ROW_DATA_INITIAL_TOP_ATTRIBUTE, editor.dom.getPos(target).y);
            lastY = undefined;
            setupBaseDrag(target, rowDragHandler);
        } else {
            clearBars();
        }
    }

    function mouseOverHandler(e) {
        if (dragging) {
            return;
        }

        var table = editor.dom.getParent(e.target, 'table');

        if (table && getBody().contains(table) && table.getAttribute('contenteditable') !== 'false' && !editor.dom.getParent(table, '[contenteditable="false"]', getBody())) {
            hoverTable = table;
            refreshBars(table);
        }
    }

    // keep cell widths in step when the table is resized with the corner handles
    function onObjectResized(ed, table) {
        if (!table || table.nodeName !== 'TABLE') {
            return;
        }

        var newCellSizes = [];

        each(table.rows, function (row) {
            each(row.cells, function (cell) {
                newCellSizes.push({
                    cell: cell,
                    width: parseFloat(editor.dom.getStyle(cell, 'width', true))
                });
            });
        });

        each(newCellSizes, function (item) {
            if (isNaN(item.width)) {
                return;
            }

            editor.dom.setStyle(item.cell, 'width', formatSize(item.width, 'px'));
            editor.dom.setAttrib(item.cell, 'width', null);
        });
    }

    editor.onInit.add(function () {
        editor.dom.bind(getBody(), 'mousedown', mouseDownHandler);
        editor.dom.bind(getBody(), 'mouseover', mouseOverHandler);

        // created with the selection, after plugins
        if (editor.onObjectResized) {
            editor.onObjectResized.add(onObjectResized);
        }
    });

    // stop the caret moving into the bars
    editor.onKeyDown.add(function (ed, e) {
        switch (e.keyCode) {
            case VK.LEFT:
            case VK.RIGHT:
            case VK.UP:
            case VK.DOWN:
                clearBars();
                break;
        }
    });

    editor.onRemove.add(function () {
        cancelDelayedDropEvent();
        clearBars();

        var body = getBody();

        if (body) {
            editor.dom.unbind(body, 'mousedown', mouseDownHandler);
            editor.dom.unbind(body, 'mouseover', mouseOverHandler);
        }
    });

    return {
        adjustWidth: adjustWidth,
        adjustHeight: adjustHeight,
        clearBars: clearBars,
        drawBars: drawBars,
        isDragging: function () {
            return !!dragging;
        }
    };
}
