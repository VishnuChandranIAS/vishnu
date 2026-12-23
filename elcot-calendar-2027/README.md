# ELCOT calendar 2027

`ELCOT-calendar-2027-A3.pdf` is print-ready: 14 vector pages (cover, 12 months, holiday list), A3 portrait, scales exactly to A4.

To change dates or wording edit `dates.py`; to change a sketch edit `drawings.py`. Then:

    pip install shapely
    python3 build.py && node print.js     # print.js needs Playwright
