/* Copyright (c) 2009 Kazuhiko Arase
QRCode for JavaScript (http://www.d-project.com/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

"QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
 */
/* QRCode for JavaScript, copyright (c) 2009 Kazuhiko Arase.
 * Upstream: http://www.d-project.com/. MIT license (see QR-LICENSE.txt).
 * The Node-distributed modules are wrapped together here for Worker deployment.
 */
const qrModules = {};

qrModules['QR8bitByte'] = (module) => {
var QRMode = getQrModule('QRMode');

function QR8bitByte(data) {
	this.mode = QRMode.MODE_8BIT_BYTE;
	this.data = data;
}

QR8bitByte.prototype = {

	getLength : function() {
		return this.data.length;
	},
	
	write : function(buffer) {
		for (var i = 0; i < this.data.length; i++) {
			// not JIS ...
			buffer.put(this.data.charCodeAt(i), 8);
		}
	}
};

module.exports = QR8bitByte;

};

qrModules['QRBitBuffer'] = (module) => {
function QRBitBuffer() {
	this.buffer = [];
	this.length = 0;
}

QRBitBuffer.prototype = {

	get : function(index) {
		var bufIndex = Math.floor(index / 8);
		return ( (this.buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
	},
	
	put : function(num, length) {
		for (var i = 0; i < length; i++) {
			this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
		}
	},
	
	getLengthInBits : function() {
		return this.length;
	},
	
	putBit : function(bit) {
	
		var bufIndex = Math.floor(this.length / 8);
		if (this.buffer.length <= bufIndex) {
			this.buffer.push(0);
		}
	
		if (bit) {
			this.buffer[bufIndex] |= (0x80 >>> (this.length % 8) );
		}
	
		this.length++;
	}
};

module.exports = QRBitBuffer;

};

qrModules['QRErrorCorrectLevel'] = (module) => {
module.exports = {
	L : 1,
	M : 0,
	Q : 3,
	H : 2
};


};

qrModules['QRMaskPattern'] = (module) => {
module.exports = {
	PATTERN000 : 0,
	PATTERN001 : 1,
	PATTERN010 : 2,
	PATTERN011 : 3,
	PATTERN100 : 4,
	PATTERN101 : 5,
	PATTERN110 : 6,
	PATTERN111 : 7
};

};

qrModules['QRMath'] = (module) => {
var QRMath = {

	glog : function(n) {
	
		if (n < 1) {
			throw new Error("glog(" + n + ")");
		}
		
		return QRMath.LOG_TABLE[n];
	},
	
	gexp : function(n) {
	
		while (n < 0) {
			n += 255;
		}
	
		while (n >= 256) {
			n -= 255;
		}
	
		return QRMath.EXP_TABLE[n];
	},
	
	EXP_TABLE : new Array(256),
	
	LOG_TABLE : new Array(256)

};
	
for (var i = 0; i < 8; i++) {
	QRMath.EXP_TABLE[i] = 1 << i;
}
for (var i = 8; i < 256; i++) {
	QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
		^ QRMath.EXP_TABLE[i - 5]
		^ QRMath.EXP_TABLE[i - 6]
		^ QRMath.EXP_TABLE[i - 8];
}
for (var i = 0; i < 255; i++) {
	QRMath.LOG_TABLE[QRMath.EXP_TABLE[i] ] = i;
}

module.exports = QRMath;

};

qrModules['QRMode'] = (module) => {
module.exports = {
    MODE_NUMBER :       1 << 0,
    MODE_ALPHA_NUM :    1 << 1,
    MODE_8BIT_BYTE :    1 << 2,
    MODE_KANJI :        1 << 3
};

};

qrModules['QRPolynomial'] = (module) => {
var QRMath = getQrModule('QRMath');

function QRPolynomial(num, shift) {
	if (num.length === undefined) {
		throw new Error(num.length + "/" + shift);
	}

	var offset = 0;

	while (offset < num.length && num[offset] === 0) {
		offset++;
	}

	this.num = new Array(num.length - offset + shift);
	for (var i = 0; i < num.length - offset; i++) {
		this.num[i] = num[i + offset];
	}
}

QRPolynomial.prototype = {

	get : function(index) {
		return this.num[index];
	},
	
	getLength : function() {
		return this.num.length;
	},
	
	multiply : function(e) {
	
		var num = new Array(this.getLength() + e.getLength() - 1);
	
		for (var i = 0; i < this.getLength(); i++) {
			for (var j = 0; j < e.getLength(); j++) {
				num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i) ) + QRMath.glog(e.get(j) ) );
			}
		}
	
		return new QRPolynomial(num, 0);
	},
	
	mod : function(e) {
	
		if (this.getLength() - e.getLength() < 0) {
			return this;
		}
	
		var ratio = QRMath.glog(this.get(0) ) - QRMath.glog(e.get(0) );
	
		var num = new Array(this.getLength() );
		
		for (var i = 0; i < this.getLength(); i++) {
			num[i] = this.get(i);
		}
		
		for (var x = 0; x < e.getLength(); x++) {
			num[x] ^= QRMath.gexp(QRMath.glog(e.get(x) ) + ratio);
		}
	
		// recursive call
		return new QRPolynomial(num, 0).mod(e);
	}
};

module.exports = QRPolynomial;

};

qrModules['QRRSBlock'] = (module) => {
var QRErrorCorrectLevel = getQrModule('QRErrorCorrectLevel');

function QRRSBlock(totalCount, dataCount) {
	this.totalCount = totalCount;
	this.dataCount  = dataCount;
}

QRRSBlock.RS_BLOCK_TABLE = [

	// L
	// M
	// Q
	// H

	// 1
	[1, 26, 19],
	[1, 26, 16],
	[1, 26, 13],
	[1, 26, 9],
	
	// 2
	[1, 44, 34],
	[1, 44, 28],
	[1, 44, 22],
	[1, 44, 16],

	// 3
	[1, 70, 55],
	[1, 70, 44],
	[2, 35, 17],
	[2, 35, 13],

	// 4		
	[1, 100, 80],
	[2, 50, 32],
	[2, 50, 24],
	[4, 25, 9],
	
	// 5
	[1, 134, 108],
	[2, 67, 43],
	[2, 33, 15, 2, 34, 16],
	[2, 33, 11, 2, 34, 12],
	
	// 6
	[2, 86, 68],
	[4, 43, 27],
	[4, 43, 19],
	[4, 43, 15],
	
	// 7		
	[2, 98, 78],
	[4, 49, 31],
	[2, 32, 14, 4, 33, 15],
	[4, 39, 13, 1, 40, 14],
	
	// 8
	[2, 121, 97],
	[2, 60, 38, 2, 61, 39],
	[4, 40, 18, 2, 41, 19],
	[4, 40, 14, 2, 41, 15],
	
	// 9
	[2, 146, 116],
	[3, 58, 36, 2, 59, 37],
	[4, 36, 16, 4, 37, 17],
	[4, 36, 12, 4, 37, 13],
	
	// 10		
	[2, 86, 68, 2, 87, 69],
	[4, 69, 43, 1, 70, 44],
	[6, 43, 19, 2, 44, 20],
	[6, 43, 15, 2, 44, 16],

	// 11
	[4, 101, 81],
	[1, 80, 50, 4, 81, 51],
	[4, 50, 22, 4, 51, 23],
	[3, 36, 12, 8, 37, 13],

	// 12
	[2, 116, 92, 2, 117, 93],
	[6, 58, 36, 2, 59, 37],
	[4, 46, 20, 6, 47, 21],
	[7, 42, 14, 4, 43, 15],

	// 13
	[4, 133, 107],
	[8, 59, 37, 1, 60, 38],
	[8, 44, 20, 4, 45, 21],
	[12, 33, 11, 4, 34, 12],

	// 14
	[3, 145, 115, 1, 146, 116],
	[4, 64, 40, 5, 65, 41],
	[11, 36, 16, 5, 37, 17],
	[11, 36, 12, 5, 37, 13],

	// 15
	[5, 109, 87, 1, 110, 88],
	[5, 65, 41, 5, 66, 42],
	[5, 54, 24, 7, 55, 25],
	[11, 36, 12],

	// 16
	[5, 122, 98, 1, 123, 99],
	[7, 73, 45, 3, 74, 46],
	[15, 43, 19, 2, 44, 20],
	[3, 45, 15, 13, 46, 16],

	// 17
	[1, 135, 107, 5, 136, 108],
	[10, 74, 46, 1, 75, 47],
	[1, 50, 22, 15, 51, 23],
	[2, 42, 14, 17, 43, 15],

	// 18
	[5, 150, 120, 1, 151, 121],
	[9, 69, 43, 4, 70, 44],
	[17, 50, 22, 1, 51, 23],
	[2, 42, 14, 19, 43, 15],

	// 19
	[3, 141, 113, 4, 142, 114],
	[3, 70, 44, 11, 71, 45],
	[17, 47, 21, 4, 48, 22],
	[9, 39, 13, 16, 40, 14],

	// 20
	[3, 135, 107, 5, 136, 108],
	[3, 67, 41, 13, 68, 42],
	[15, 54, 24, 5, 55, 25],
	[15, 43, 15, 10, 44, 16],

	// 21
	[4, 144, 116, 4, 145, 117],
	[17, 68, 42],
	[17, 50, 22, 6, 51, 23],
	[19, 46, 16, 6, 47, 17],

	// 22
	[2, 139, 111, 7, 140, 112],
	[17, 74, 46],
	[7, 54, 24, 16, 55, 25],
	[34, 37, 13],

	// 23
	[4, 151, 121, 5, 152, 122],
	[4, 75, 47, 14, 76, 48],
	[11, 54, 24, 14, 55, 25],
	[16, 45, 15, 14, 46, 16],

	// 24
	[6, 147, 117, 4, 148, 118],
	[6, 73, 45, 14, 74, 46],
	[11, 54, 24, 16, 55, 25],
	[30, 46, 16, 2, 47, 17],

	// 25
	[8, 132, 106, 4, 133, 107],
	[8, 75, 47, 13, 76, 48],
	[7, 54, 24, 22, 55, 25],
	[22, 45, 15, 13, 46, 16],

	// 26
	[10, 142, 114, 2, 143, 115],
	[19, 74, 46, 4, 75, 47],
	[28, 50, 22, 6, 51, 23],
	[33, 46, 16, 4, 47, 17],

	// 27
	[8, 152, 122, 4, 153, 123],
	[22, 73, 45, 3, 74, 46],
	[8, 53, 23, 26, 54, 24],
	[12, 45, 15, 28, 46, 16],

	// 28
	[3, 147, 117, 10, 148, 118],
	[3, 73, 45, 23, 74, 46],
	[4, 54, 24, 31, 55, 25],
	[11, 45, 15, 31, 46, 16],

	// 29
	[7, 146, 116, 7, 147, 117],
	[21, 73, 45, 7, 74, 46],
	[1, 53, 23, 37, 54, 24],
	[19, 45, 15, 26, 46, 16],

	// 30
	[5, 145, 115, 10, 146, 116],
	[19, 75, 47, 10, 76, 48],
	[15, 54, 24, 25, 55, 25],
	[23, 45, 15, 25, 46, 16],

	// 31
	[13, 145, 115, 3, 146, 116],
	[2, 74, 46, 29, 75, 47],
	[42, 54, 24, 1, 55, 25],
	[23, 45, 15, 28, 46, 16],

	// 32
	[17, 145, 115],
	[10, 74, 46, 23, 75, 47],
	[10, 54, 24, 35, 55, 25],
	[19, 45, 15, 35, 46, 16],

	// 33
	[17, 145, 115, 1, 146, 116],
	[14, 74, 46, 21, 75, 47],
	[29, 54, 24, 19, 55, 25],
	[11, 45, 15, 46, 46, 16],

	// 34
	[13, 145, 115, 6, 146, 116],
	[14, 74, 46, 23, 75, 47],
	[44, 54, 24, 7, 55, 25],
	[59, 46, 16, 1, 47, 17],

	// 35
	[12, 151, 121, 7, 152, 122],
	[12, 75, 47, 26, 76, 48],
	[39, 54, 24, 14, 55, 25],
	[22, 45, 15, 41, 46, 16],

	// 36
	[6, 151, 121, 14, 152, 122],
	[6, 75, 47, 34, 76, 48],
	[46, 54, 24, 10, 55, 25],
	[2, 45, 15, 64, 46, 16],

	// 37
	[17, 152, 122, 4, 153, 123],
	[29, 74, 46, 14, 75, 47],
	[49, 54, 24, 10, 55, 25],
	[24, 45, 15, 46, 46, 16],

	// 38
	[4, 152, 122, 18, 153, 123],
	[13, 74, 46, 32, 75, 47],
	[48, 54, 24, 14, 55, 25],
	[42, 45, 15, 32, 46, 16],

	// 39
	[20, 147, 117, 4, 148, 118],
	[40, 75, 47, 7, 76, 48],
	[43, 54, 24, 22, 55, 25],
	[10, 45, 15, 67, 46, 16],

	// 40
	[19, 148, 118, 6, 149, 119],
	[18, 75, 47, 31, 76, 48],
	[34, 54, 24, 34, 55, 25],
	[20, 45, 15, 61, 46, 16]
];

QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
	
	var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
	
	if (rsBlock === undefined) {
		throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
	}

	var length = rsBlock.length / 3;
	
	var list = [];
	
	for (var i = 0; i < length; i++) {

		var count = rsBlock[i * 3 + 0];
		var totalCount = rsBlock[i * 3 + 1];
		var dataCount  = rsBlock[i * 3 + 2];

		for (var j = 0; j < count; j++) {
			list.push(new QRRSBlock(totalCount, dataCount) );	
		}
	}
	
	return list;
};

QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {

	switch(errorCorrectLevel) {
	case QRErrorCorrectLevel.L :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
	case QRErrorCorrectLevel.M :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
	case QRErrorCorrectLevel.Q :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
	case QRErrorCorrectLevel.H :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
	default :
		return undefined;
	}
};

module.exports = QRRSBlock;

};

qrModules['QRUtil'] = (module) => {
var QRMode = getQrModule('QRMode');
var QRPolynomial = getQrModule('QRPolynomial');
var QRMath = getQrModule('QRMath');
var QRMaskPattern = getQrModule('QRMaskPattern');

var QRUtil = {

    PATTERN_POSITION_TABLE : [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],        
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170]
    ],

    G15 : (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
    G18 : (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
    G15_MASK : (1 << 14) | (1 << 12) | (1 << 10)    | (1 << 4) | (1 << 1),

    getBCHTypeInfo : function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
            d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) ) );    
        }
        return ( (data << 10) | d) ^ QRUtil.G15_MASK;
    },

    getBCHTypeNumber : function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
            d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) ) );    
        }
        return (data << 12) | d;
    },

    getBCHDigit : function(data) {

        var digit = 0;

        while (data !== 0) {
            digit++;
            data >>>= 1;
        }

        return digit;
    },

    getPatternPosition : function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },

    getMask : function(maskPattern, i, j) {
        
        switch (maskPattern) {
            
        case QRMaskPattern.PATTERN000 : return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001 : return i % 2 === 0;
        case QRMaskPattern.PATTERN010 : return j % 3 === 0;
        case QRMaskPattern.PATTERN011 : return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100 : return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 === 0;
        case QRMaskPattern.PATTERN101 : return (i * j) % 2 + (i * j) % 3 === 0;
        case QRMaskPattern.PATTERN110 : return ( (i * j) % 2 + (i * j) % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111 : return ( (i * j) % 3 + (i + j) % 2) % 2 === 0;

        default :
            throw new Error("bad maskPattern:" + maskPattern);
        }
    },

    getErrorCorrectPolynomial : function(errorCorrectLength) {

        var a = new QRPolynomial([1], 0);

        for (var i = 0; i < errorCorrectLength; i++) {
            a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0) );
        }

        return a;
    },

    getLengthInBits : function(mode, type) {

        if (1 <= type && type < 10) {

            // 1 - 9

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 10;
            case QRMode.MODE_ALPHA_NUM  : return 9;
            case QRMode.MODE_8BIT_BYTE  : return 8;
            case QRMode.MODE_KANJI      : return 8;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 27) {

            // 10 - 26

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 12;
            case QRMode.MODE_ALPHA_NUM  : return 11;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 10;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 41) {

            // 27 - 40

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 14;
            case QRMode.MODE_ALPHA_NUM  : return 13;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 12;
            default :
                throw new Error("mode:" + mode);
            }

        } else {
            throw new Error("type:" + type);
        }
    },

    getLostPoint : function(qrCode) {
        
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0; 
        var col = 0;

        
        // LEVEL1
        
        for (row = 0; row < moduleCount; row++) {

            for (col = 0; col < moduleCount; col++) {

                var sameCount = 0;
                var dark = qrCode.isDark(row, col);

                for (var r = -1; r <= 1; r++) {

                    if (row + r < 0 || moduleCount <= row + r) {
                        continue;
                    }

                    for (var c = -1; c <= 1; c++) {

                        if (col + c < 0 || moduleCount <= col + c) {
                            continue;
                        }

                        if (r === 0 && c === 0) {
                            continue;
                        }

                        if (dark === qrCode.isDark(row + r, col + c) ) {
                            sameCount++;
                        }
                    }
                }

                if (sameCount > 5) {
                    lostPoint += (3 + sameCount - 5);
                }
            }
        }

        // LEVEL2

        for (row = 0; row < moduleCount - 1; row++) {
            for (col = 0; col < moduleCount - 1; col++) {
                var count = 0;
                if (qrCode.isDark(row,     col    ) ) count++;
                if (qrCode.isDark(row + 1, col    ) ) count++;
                if (qrCode.isDark(row,     col + 1) ) count++;
                if (qrCode.isDark(row + 1, col + 1) ) count++;
                if (count === 0 || count === 4) {
                    lostPoint += 3;
                }
            }
        }

        // LEVEL3

        for (row = 0; row < moduleCount; row++) {
            for (col = 0; col < moduleCount - 6; col++) {
                if (qrCode.isDark(row, col) && 
                        !qrCode.isDark(row, col + 1) && 
                         qrCode.isDark(row, col + 2) && 
                         qrCode.isDark(row, col + 3) && 
                         qrCode.isDark(row, col + 4) && 
                        !qrCode.isDark(row, col + 5) && 
                         qrCode.isDark(row, col + 6) ) {
                    lostPoint += 40;
                }
            }
        }

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount - 6; row++) {
                if (qrCode.isDark(row, col) &&
                        !qrCode.isDark(row + 1, col) &&
                         qrCode.isDark(row + 2, col) &&
                         qrCode.isDark(row + 3, col) &&
                         qrCode.isDark(row + 4, col) &&
                        !qrCode.isDark(row + 5, col) &&
                         qrCode.isDark(row + 6, col) ) {
                    lostPoint += 40;
                }
            }
        }

        // LEVEL4
        
        var darkCount = 0;

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount; row++) {
                if (qrCode.isDark(row, col) ) {
                    darkCount++;
                }
            }
        }
        
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;

        return lostPoint;       
    }

};

module.exports = QRUtil;

};

qrModules['index'] = (module) => {
//---------------------------------------------------------------------
// QRCode for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//   http://www.opensource.org/licenses/mit-license.php
//
// The word "QR Code" is registered trademark of 
// DENSO WAVE INCORPORATED
//   http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------
// Modified to work in node for this project (and some refactoring)
//---------------------------------------------------------------------

var QR8bitByte = getQrModule('QR8bitByte');
var QRUtil = getQrModule('QRUtil');
var QRPolynomial = getQrModule('QRPolynomial');
var QRRSBlock = getQrModule('QRRSBlock');
var QRBitBuffer = getQrModule('QRBitBuffer');

function QRCode(typeNumber, errorCorrectLevel) {
	this.typeNumber = typeNumber;
	this.errorCorrectLevel = errorCorrectLevel;
	this.modules = null;
	this.moduleCount = 0;
	this.dataCache = null;
	this.dataList = [];
}

QRCode.prototype = {
	
	addData : function(data) {
		var newData = new QR8bitByte(data);
		this.dataList.push(newData);
		this.dataCache = null;
	},
	
	isDark : function(row, col) {
		if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
			throw new Error(row + "," + col);
		}
		return this.modules[row][col];
	},

	getModuleCount : function() {
		return this.moduleCount;
	},
	
	make : function() {
		// Calculate automatically typeNumber if provided is < 1
		if (this.typeNumber < 1 ){
			var typeNumber = 1;
			for (typeNumber = 1; typeNumber < 40; typeNumber++) {
				var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);

				var buffer = new QRBitBuffer();
				var totalDataCount = 0;
				for (var i = 0; i < rsBlocks.length; i++) {
					totalDataCount += rsBlocks[i].dataCount;
				}

				for (var x = 0; x < this.dataList.length; x++) {
					var data = this.dataList[x];
					buffer.put(data.mode, 4);
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
					data.write(buffer);
				}
				if (buffer.getLengthInBits() <= totalDataCount * 8)
					break;
			}
			this.typeNumber = typeNumber;
		}
		this.makeImpl(false, this.getBestMaskPattern() );
	},
	
	makeImpl : function(test, maskPattern) {
		
		this.moduleCount = this.typeNumber * 4 + 17;
		this.modules = new Array(this.moduleCount);
		
		for (var row = 0; row < this.moduleCount; row++) {
			
			this.modules[row] = new Array(this.moduleCount);
			
			for (var col = 0; col < this.moduleCount; col++) {
				this.modules[row][col] = null;//(col + row) % 3;
			}
		}
	
		this.setupPositionProbePattern(0, 0);
		this.setupPositionProbePattern(this.moduleCount - 7, 0);
		this.setupPositionProbePattern(0, this.moduleCount - 7);
		this.setupPositionAdjustPattern();
		this.setupTimingPattern();
		this.setupTypeInfo(test, maskPattern);
		
		if (this.typeNumber >= 7) {
			this.setupTypeNumber(test);
		}
	
		if (this.dataCache === null) {
			this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
		}
	
		this.mapData(this.dataCache, maskPattern);
	},

	setupPositionProbePattern : function(row, col)  {
		
		for (var r = -1; r <= 7; r++) {
			
			if (row + r <= -1 || this.moduleCount <= row + r) continue;
			
			for (var c = -1; c <= 7; c++) {
				
				if (col + c <= -1 || this.moduleCount <= col + c) continue;
				
				if ( (0 <= r && r <= 6 && (c === 0 || c === 6) ) || 
                     (0 <= c && c <= 6 && (r === 0 || r === 6) ) || 
                     (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
					this.modules[row + r][col + c] = true;
				} else {
					this.modules[row + r][col + c] = false;
				}
			}		
		}		
	},
	
	getBestMaskPattern : function() {
	
		var minLostPoint = 0;
		var pattern = 0;
	
		for (var i = 0; i < 8; i++) {
			
			this.makeImpl(true, i);
	
			var lostPoint = QRUtil.getLostPoint(this);
	
			if (i === 0 || minLostPoint >  lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
	
		return pattern;
	},
	
	createMovieClip : function(target_mc, instance_name, depth) {
	
		var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
		var cs = 1;
	
		this.make();

		for (var row = 0; row < this.modules.length; row++) {
			
			var y = row * cs;
			
			for (var col = 0; col < this.modules[row].length; col++) {
	
				var x = col * cs;
				var dark = this.modules[row][col];
			
				if (dark) {
					qr_mc.beginFill(0, 100);
					qr_mc.moveTo(x, y);
					qr_mc.lineTo(x + cs, y);
					qr_mc.lineTo(x + cs, y + cs);
					qr_mc.lineTo(x, y + cs);
					qr_mc.endFill();
				}
			}
		}
		
		return qr_mc;
	},

	setupTimingPattern : function() {
		
		for (var r = 8; r < this.moduleCount - 8; r++) {
			if (this.modules[r][6] !== null) {
				continue;
			}
			this.modules[r][6] = (r % 2 === 0);
		}
	
		for (var c = 8; c < this.moduleCount - 8; c++) {
			if (this.modules[6][c] !== null) {
				continue;
			}
			this.modules[6][c] = (c % 2 === 0);
		}
	},
	
	setupPositionAdjustPattern : function() {
	
		var pos = QRUtil.getPatternPosition(this.typeNumber);
		
		for (var i = 0; i < pos.length; i++) {
		
			for (var j = 0; j < pos.length; j++) {
			
				var row = pos[i];
				var col = pos[j];
				
				if (this.modules[row][col] !== null) {
					continue;
				}
				
				for (var r = -2; r <= 2; r++) {
				
					for (var c = -2; c <= 2; c++) {
					
						if (Math.abs(r) === 2 || 
                            Math.abs(c) === 2 ||
                            (r === 0 && c === 0) ) {
							this.modules[row + r][col + c] = true;
						} else {
							this.modules[row + r][col + c] = false;
						}
					}
				}
			}
		}
	},
	
	setupTypeNumber : function(test) {
	
		var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
	
		for (var i = 0; i < 18; i++) {
			mod = (!test && ( (bits >> i) & 1) === 1);
			this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
		}
	
		for (var x = 0; x < 18; x++) {
			mod = (!test && ( (bits >> x) & 1) === 1);
			this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
		}
	},
	
	setupTypeInfo : function(test, maskPattern) {
	
		var data = (this.errorCorrectLevel << 3) | maskPattern;
		var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
	
		// vertical		
		for (var v = 0; v < 15; v++) {
	
			mod = (!test && ( (bits >> v) & 1) === 1);
	
			if (v < 6) {
				this.modules[v][8] = mod;
			} else if (v < 8) {
				this.modules[v + 1][8] = mod;
			} else {
				this.modules[this.moduleCount - 15 + v][8] = mod;
			}
		}
	
		// horizontal
		for (var h = 0; h < 15; h++) {
	
			mod = (!test && ( (bits >> h) & 1) === 1);
			
			if (h < 8) {
				this.modules[8][this.moduleCount - h - 1] = mod;
			} else if (h < 9) {
				this.modules[8][15 - h - 1 + 1] = mod;
			} else {
				this.modules[8][15 - h - 1] = mod;
			}
		}
	
		// fixed module
		this.modules[this.moduleCount - 8][8] = (!test);
	
	},
	
	mapData : function(data, maskPattern) {
		
		var inc = -1;
		var row = this.moduleCount - 1;
		var bitIndex = 7;
		var byteIndex = 0;
		
		for (var col = this.moduleCount - 1; col > 0; col -= 2) {
	
			if (col === 6) col--;
	
			while (true) {
	
				for (var c = 0; c < 2; c++) {
					
					if (this.modules[row][col - c] === null) {
						
						var dark = false;
	
						if (byteIndex < data.length) {
							dark = ( ( (data[byteIndex] >>> bitIndex) & 1) === 1);
						}
	
						var mask = QRUtil.getMask(maskPattern, row, col - c);
	
						if (mask) {
							dark = !dark;
						}
						
						this.modules[row][col - c] = dark;
						bitIndex--;
	
						if (bitIndex === -1) {
							byteIndex++;
							bitIndex = 7;
						}
					}
				}
								
				row += inc;
	
				if (row < 0 || this.moduleCount <= row) {
					row -= inc;
					inc = -inc;
					break;
				}
			}
		}
		
	}

};

QRCode.PAD0 = 0xEC;
QRCode.PAD1 = 0x11;

QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
	
	var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
	
	var buffer = new QRBitBuffer();
	
	for (var i = 0; i < dataList.length; i++) {
		var data = dataList[i];
		buffer.put(data.mode, 4);
		buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
		data.write(buffer);
	}

	// calc num max data.
	var totalDataCount = 0;
	for (var x = 0; x < rsBlocks.length; x++) {
		totalDataCount += rsBlocks[x].dataCount;
	}

	if (buffer.getLengthInBits() > totalDataCount * 8) {
		throw new Error("code length overflow. (" + 
            buffer.getLengthInBits() + 
            ">" +  
            totalDataCount * 8 + 
            ")");
	}

	// end code
	if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
		buffer.put(0, 4);
	}

	// padding
	while (buffer.getLengthInBits() % 8 !== 0) {
		buffer.putBit(false);
	}

	// padding
	while (true) {
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD0, 8);
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD1, 8);
	}

	return QRCode.createBytes(buffer, rsBlocks);
};

QRCode.createBytes = function(buffer, rsBlocks) {

	var offset = 0;
	
	var maxDcCount = 0;
	var maxEcCount = 0;
	
	var dcdata = new Array(rsBlocks.length);
	var ecdata = new Array(rsBlocks.length);
	
	for (var r = 0; r < rsBlocks.length; r++) {

		var dcCount = rsBlocks[r].dataCount;
		var ecCount = rsBlocks[r].totalCount - dcCount;

		maxDcCount = Math.max(maxDcCount, dcCount);
		maxEcCount = Math.max(maxEcCount, ecCount);
		
		dcdata[r] = new Array(dcCount);
		
		for (var i = 0; i < dcdata[r].length; i++) {
			dcdata[r][i] = 0xff & buffer.buffer[i + offset];
		}
		offset += dcCount;
		
		var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
		var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);

		var modPoly = rawPoly.mod(rsPoly);
		ecdata[r] = new Array(rsPoly.getLength() - 1);
		for (var x = 0; x < ecdata[r].length; x++) {
            var modIndex = x + modPoly.getLength() - ecdata[r].length;
			ecdata[r][x] = (modIndex >= 0)? modPoly.get(modIndex) : 0;
		}

	}
	
	var totalCodeCount = 0;
	for (var y = 0; y < rsBlocks.length; y++) {
		totalCodeCount += rsBlocks[y].totalCount;
	}

	var data = new Array(totalCodeCount);
	var index = 0;

	for (var z = 0; z < maxDcCount; z++) {
		for (var s = 0; s < rsBlocks.length; s++) {
			if (z < dcdata[s].length) {
				data[index++] = dcdata[s][z];
			}
		}
	}

	for (var xx = 0; xx < maxEcCount; xx++) {
		for (var t = 0; t < rsBlocks.length; t++) {
			if (xx < ecdata[t].length) {
				data[index++] = ecdata[t][xx];
			}
		}
	}

	return data;

};

module.exports = QRCode;

};

const qrCache = {};
function getQrModule(name) {
  if (qrCache[name]) return qrCache[name].exports;
  const module = { exports: {} };
  qrCache[name] = module;
  qrModules[name](module);
  return module.exports;
}
const QRCode = getQrModule('index');
const QRLevel = getQrModule('QRErrorCorrectLevel');


const now = () => new Date().toISOString();
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0,10);
const id = () => crypto.randomUUID();
const enc = new TextEncoder();
const dec = new TextDecoder();
const plus = (ms) => new Date(Date.now() + ms).toISOString();
const hex = (bytes) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2,'0')).join('');
const randomHex = (length) => hex(crypto.getRandomValues(new Uint8Array(length)));
const reference = (prefix) => `${prefix}-${new Date().getUTCFullYear()}-${randomHex(5).toUpperCase()}`;
const isPreview = (env) => env.PORTAL_MODE !== 'production';
const allPermissions = ['applications','members','content','publish','grievances','appointments','documents','payments','reports','settings','audit'];
const defaultPermissions = {
  president:['applications','documents','reports'], secretary:['applications','members','content','publish','grievances','appointments','documents','payments','reports'],
  staff:['applications','members','content','grievances','appointments']
};
const documentKinds = ['Membership certificate','Renewal certificate','No-dues certificate','Identity card','Official letter'];
const providerEnabled = (env) => Boolean(!isPreview(env) && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
const productionReady = (env) => isPreview(env) || (typeof env.PORTAL_ENCRYPTION_KEY === 'string' && /^[a-f0-9]{64}$/i.test(env.PORTAL_ENCRYPTION_KEY));
const settingsKeys = ['name','court','introduction','address','hours','phone','email','map_url','logo_url','welcome_title','welcome_label','welcome_body','footer_text','signatory','document_footer','membership_fee','renewal_fee','registration_fields','notification_submission','notification_review','notification_grievance','notification_payment'];

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function expect(condition,status,message) {
  if (!condition) throw new Problem(status,message);
}
function clean(data,key,max = 200,required = false) {
  const raw = data instanceof FormData ? data.get(key) : data?.[key];
  const value = typeof raw === 'string' ? raw.trim().replaceAll('\0','') : '';
  expect(!required || value.length > 0,422,`Enter ${key.replaceAll('_',' ')}.`);
  expect(value.length <= max,422,`${key.replaceAll('_',' ')} can contain at most ${max} characters.`);
  return value;
}
const valueOf = (data,key) => data instanceof FormData ? data.get(key) : data?.[key];
const checked = (data,key) => ['on','true',true,1,'1'].includes(valueOf(data,key));
function choice(value, options) {
  expect(options.includes(value),422,'Choose a supported option.');
  return value;
}
function dateOnly(value) {
  if (!value) return null;
  const parsed = new Date(value + 'T00:00:00Z');
  expect(/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value,422,'Enter a valid calendar date.');
  return value;
}
function httpsUrl(value) {
  if (!value) return '';
  let parsed;
  try { parsed = new URL(value); } catch { throw new Problem(422,'Enter a valid HTTPS URL.'); }
  expect(parsed.protocol === 'https:' && !parsed.username && !parsed.password,422,'Enter a valid HTTPS URL.');
  return parsed.href;
}
function emailOf(data) {
  const email = clean(data,'email',254,true).toLowerCase();
  expect(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/[<>]/.test(email),422,'Enter a valid email address.');
  return email;
}
function phoneOf(data) {
  const phone = clean(data,'phone',22,true).replace(/[ ()-]/g,'');
  expect(/^\+?[0-9]{10,15}$/.test(phone),422,'Enter a valid mobile number.');
  return phone;
}
async function dataOf(request, max = 16384) {
  const body = request.body?.getReader();
  expect(body,400,'Request body is missing.');
  const chunks = [];
  let length = 0;
  while (true) {
    const {done,value} = await body.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) { await body.cancel(); throw new Problem(413,'The submission or file is too large.'); }
    chunks.push(value);
  }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk,offset); offset += chunk.byteLength; }
  const type = request.headers.get('content-type') || '';
  try {
    if (type.startsWith('multipart/form-data')) return await new Response(buffer,{headers:{'content-type':type}}).formData();
    if (type.startsWith('application/json')) {
      const result = JSON.parse(dec.decode(buffer));
      expect(result && !Array.isArray(result) && typeof result === 'object',400,'Use a JSON object.');
      return result;
    }
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400,'The submitted form could not be read.');
  }
  throw new Problem(415,'Unsupported request format.');
}
const FormLimit = 3200000;
function db(env) {
  expect(env.DB,503,'Database configuration is pending.');
  const prepare = (sql,values = []) => env.DB.prepare(sql).bind(...values);
  return {
    prepare,
    async all(sql,...values) { return (await prepare(sql,values).all()).results || []; },
    first(sql,...values) { return prepare(sql,values).first(); },
    run(sql,...values) { return prepare(sql,values).run(); },
    batch(queries) { return env.DB.batch(queries.map(([sql,...values]) => prepare(sql,values))); }
  };
}
async function digest(text) { return hex(await crypto.subtle.digest('SHA-256',enc.encode(text))); }
async function hmac(key,value,hash = 'SHA-256') {
  const imported = await crypto.subtle.importKey('raw',key,{name:'HMAC',hash},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',imported,value));
}
function constantEqual(left,right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let diff = 0;
  for (let offset = 0; offset < left.length; offset++) diff |= left.charCodeAt(offset) ^ right.charCodeAt(offset);
  return diff === 0;
}
function asBytes(value) {
  return new Uint8Array(value.match(/.{2}/g)?.map((byte) => parseInt(byte,16)) || []);
}
async function passwordHash(password, env, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey('raw',enc.encode(password + (env.PORTAL_PASSWORD_PEPPER || '')),'PBKDF2',false,['deriveBits']);
  const hash = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:asBytes(salt),iterations:100000},key,256);
  return `pbkdf2:${salt}:${hex(hash)}`;
}
function passwordOf(data) {
  const password = valueOf(data,'password');
  expect(typeof password === 'string' && password.length >= 12 && password.length <= 128,422,'Use a password with 12–128 characters.');
  return password;
}
async function seal(text,env,scope) {
  if (!env.PORTAL_ENCRYPTION_KEY) return text;
  const {iv,cipher} = await encrypt(enc.encode(text),env,scope);
  return 'enc1:' + hex(iv) + ':' + hex(cipher);
}
async function unseal(text,env,scope) {
  if (!text?.startsWith('enc1:')) return text;
  const [,iv,bytes] = text.split(':');
  return dec.decode(await decrypt(asBytes(bytes),asBytes(iv),env,scope));
}
async function encryptionKey(env,operation) {
  return crypto.subtle.importKey('raw',asBytes(env.PORTAL_ENCRYPTION_KEY),'AES-GCM',false,[operation]);
}
async function encrypt(bytes,env,scope) {
  const key = await encryptionKey(env,'encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(scope)},key,bytes);
  return {iv,cipher};
}
async function decrypt(bytes,iv,env,scope) {
  return crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(scope)},await encryptionKey(env,'decrypt'),bytes);
}
function bytesFromHex(value) { return asBytes(value); }

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function otpKey() {
  const bits = Array.from(crypto.getRandomValues(new Uint8Array(20)), (n) => n.toString(2).padStart(8,'0')).join('');
  return bits.match(/.{5}/g).map((chunk) => alphabet[parseInt(chunk,2)]).join('');
}
async function totp(seed,interval) {
  const binary = Array.from(seed, (char) => alphabet.indexOf(char).toString(2).padStart(5,'0')).join('');
  const key = new Uint8Array(binary.match(/.{8}/g).map((chunk) => parseInt(chunk,2)));
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0,BigInt(interval));
  const signed = await hmac(key,msg,'SHA-1');
  const offset = signed.at(-1) & 15;
  const n = new DataView(signed.buffer).getUint32(offset) & 0x7fffffff;
  return String(n % 1000000).padStart(6,'0');
}
async function userView(database,user) {
  const {id,name,email,phone,role,email_verified,phone_verified} = user;
  const perms = role === 'superadmin' ? allPermissions : role === 'advocate' ? [] : (await database.all('SELECT permission FROM role_permissions WHERE role=?',role)).map((x) => x.permission);
  return {id,name,email,phone,role,email_verified,phone_verified,permissions:perms};
}
function authorized(user,permission) {
  return user?.role === 'superadmin' || user?.permissions.includes(permission);
}
function requireUser(user) { expect(user,401,'Sign in to continue.'); return user; }
function requireAdvocate(user) { expect(requireUser(user).role === 'advocate',403,'An advocate account is required.'); }
function requireStaff(user,permission) {
  expect(requireUser(user).role !== 'advocate' && (!permission || authorized(user,permission)),403,'This account does not have permission for this action.');
}
const audit = (actor,action,target) => ['INSERT INTO audit(id,actor_id,action,target,created_at) VALUES(?,?,?,?,?)',id(),actor?.id || null,action,target || '',now()];
const notification = (uid,title,body) => ['INSERT INTO notifications(id,user_id,title,body,created_at) VALUES(?,?,?,?,?)',id(),uid,title,body,now()];
async function getSettings(database) {
  return Object.fromEntries((await database.all('SELECT key,value FROM settings')).map((x) => [x.key,x.value]));
}
const settingCommand = (key,value) => ['INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',key,value,now()];
async function delivery(env,channel,target,title,message) {
  if (isPreview(env)) return false;
  if (channel === 'email' && env.MAIL_API_TOKEN && env.MAIL_FROM) {
    const response = await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer ' + env.MAIL_API_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({from:env.MAIL_FROM,to:[target],subject:title,text:message})});
    expect(response.ok,502,'The email service could not deliver the message.');
    return true;
  }
  if (channel === 'phone' && env.SMS_PROVIDER_URL && env.SMS_PROVIDER_TOKEN) {
    const response = await fetch(httpsUrl(env.SMS_PROVIDER_URL),{method:'POST',headers:{Authorization:'Bearer ' + env.SMS_PROVIDER_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({to:target,template:title,message})});
    expect(response.ok,502,'The SMS service could not deliver the message.');
    return true;
  }
  return false;
}
function sendNotice(env,ctx,user,title,message) {
  if (isPreview(env) || !ctx?.waitUntil) return;
  ctx.waitUntil(Promise.allSettled([
    user?.email_verified ? delivery(env,'email',user.email,title,message) : false,
    user?.phone_verified ? delivery(env,'phone',user.phone,title,message) : false
  ]));
}

async function stageFile(env,data,actor,parentType,parentId,imagesOnly = false,pdfOnly = false) {
  const file = valueOf(data,'file');
  if (!file || typeof file === 'string' || !file.size) return null;
  expect(file.size <= 3000000,413,'The file must be at most 3 MB.');
  expect(env.BUCKET,503,'Document storage is unavailable.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = hex(bytes.subarray(0,8));
  const type = magic.startsWith('255044462d') ? 'application/pdf' : magic === '89504e470d0a1a0a' ? 'image/png' : magic.startsWith('ffd8ff') ? 'image/jpeg' : '';
  expect(type && type === file.type && (!imagesOnly || type.startsWith('image/')) && (!pdfOnly || type === 'application/pdf'),422,'Select a supported PDF, PNG or JPEG file with the correct extension.');
  const fileId = id();
  const safeName = file.name.replace(/[^A-Za-z0-9 ._-]/g,'_').slice(-120) || 'attachment';
  const payload = env.PORTAL_ENCRYPTION_KEY ? await encrypt(bytes,env,fileId) : null;
  await env.BUCKET.put(fileId,payload?.cipher || bytes,{customMetadata:payload ? {iv:hex(payload.iv)} : {}});
  return {id:fileId, command:['INSERT INTO files(id,owner_id,parent_type,parent_id,name,mime,size,created_at) VALUES(?,?,?,?,?,?,?,?)',
    fileId,actor.id,parentType,parentId,safeName,type,file.size,now()]};
}

async function withFile(env, file, work) {
  try { return await work(); }
  catch (error) {
    if (file) await env.BUCKET.delete(file.id).catch(() => {});
    throw error;
  }
}

function contentCommand(entry) {
  return ['INSERT INTO content(id,type,title,category,subtitle,body,event_date,published_at,status,url,file_id,attendance,version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET type=excluded.type,title=excluded.title,category=excluded.category,subtitle=excluded.subtitle,body=excluded.body,event_date=excluded.event_date,published_at=excluded.published_at,status=excluded.status,url=excluded.url,file_id=excluded.file_id,attendance=excluded.attendance,version=excluded.version,updated_at=excluded.updated_at',
    entry.id,entry.type,entry.title,entry.category || '',entry.subtitle || '',entry.body || '',entry.event_date || null,entry.published_at || null,entry.status,entry.url || '',entry.file_id || null,entry.attendance || '',entry.version || 1,entry.created_at || now(),now()];
}
const contentHistory = (entry) => ['INSERT INTO content_history(content_id,version,title,status,snapshot,created_at) VALUES(?,?,?,?,?,?)',entry.id,entry.version || 1,entry.title,entry.status,JSON.stringify(entry),now()];
function bulkInserts(commands) {
  const inserts = new Map();
  const others = [];
  for (const [sql,...parameters] of commands) {
    const match = sql.match(/^(INSERT (?:OR IGNORE )?INTO [^(]+\([^)]+\) VALUES)(\([?,]+\))$/);
    if (!match || !parameters.length) { others.push([sql,...parameters]); continue; }
    const rows = inserts.get(sql) || [];
    rows.push(parameters);
    inserts.set(sql,rows);
  }
  const result = [];
  for (const [sql,rows] of inserts) {
    const [,prefix,values] = sql.match(/^(.* VALUES)(\([?,]+\))$/);
    const step = Math.floor(90 / rows[0].length);
    for (let offset = 0; offset < rows.length; offset += step) {
      const group = rows.slice(offset,offset + step);
      result.push([prefix + group.map(() => values).join(','),...group.flat()]);
    }
  }
  return [...result,...others];
}

async function provision(database,env) {
  if (await database.first("SELECT key FROM settings WHERE key='_initialized'")) return;
  const settings = isPreview(env) ? {
    name:'District Court Bar Association', court:'District Court', hours:'Office hours: Mon–Fri, 10:00 AM–5:00 PM',
    address:'District Court Complex, Bar Association Office (sample location)',
    introduction:'The association supports advocates through membership services, office resources, and professional development.',
    welcome_title:'District Court Bar Association', welcome_label:'Welcome to the Bar Association',
    welcome_body:'Access association notices, advocate services and essential office resources in one place.',
    registration_fields:'enrollment_date'
  } : {name:'District Court Bar Association'};
  const records = [
    ['notice','Membership renewal window now open','Announcement','Members can submit a renewal application from the Advocate Portal. This sample announcement illustrates the renewal process.',-1],
    ['notice','Executive Committee meeting agenda','Meeting','The draft agenda covers membership reviews, notice publications, and upcoming professional development sessions.',-4],
    ['notice','Updated forms for membership services','Circular','Updated membership and renewal form examples are available under Downloads.',-8],
    ['notice','Office hours during the recess','Office Notice','Please check the published office timings before planning a visit.',-13],
    ['event','Continuing legal education workshop','Workshop','A sample session on professional practice and court procedure.',12,'Association Hall'],
    ['meeting','Executive Committee meeting','Meeting','Members will review pending applications and upcoming events.',7,'Meeting Room'],
    ['event','New member orientation','Orientation','An introduction to association services and member resources.',19,'Association Hall'],
    ['download','Membership application form','Membership','Sample form for review. You can also start an online application from the Advocate Portal.'],
    ['download','Membership renewal form','Renewal','Sample checklist and form for renewing association membership.'],
    ['download','Grievance submission guide','Office services','How to file and track an office grievance through the Advocate Portal.'],
    ['download','Certificate application guide','Documents','Review sample requirements before requesting a no-dues certificate or identity card.'],
    ['officer','President / Chairman','Executive Committee','The approved holder and term will appear here after the office publishes them.'],
    ['officer','General Secretary','Executive Committee','The approved holder and profile will appear here after office review.'],
    ['officer','Treasurer','Executive Committee','The approved holder and designation will appear here after office review.'],
    ['committee','Membership Committee','Membership services','Review membership applications and maintain membership records within delegated authority.'],
    ['committee','Professional Development Committee','Member services','Coordinate approved training, seminars and workshops for members.'],
    ['about','History and objectives','','The office may publish an approved institutional history here. The association supports its members through administrative services, professional development and meetings.'],
    ['about','Functions and scope','','This preview covers association membership and office services. Statutory enrollment is handled by the relevant Bar Council.'],
    ['about','Rules and structure','','Approved rules, committee responsibilities, and office designations will be published after review.'],
    ['faq','How do I apply for membership?','','Contact the Association office. A Super Administrator can register your member account and issue your user ID.'],
    ['faq','Is association membership the same as Bar Council enrollment?','','Association membership and statutory enrollment are separate. The relevant Bar Council administers statutory enrollment.'],
    ['faq','How do I submit a grievance?','','Sign in as an advocate and open Grievances. Updates remain on your account dashboard.'],
    ['faq','How do I verify a portal document?','','Scan its QR code or enter the printed verification code on the document verification page.'],
    ['faq','How do payments and receipts work?','','Once the approved gateway is active, submit eligible fees from Payments. A receipt is available after gateway confirmation.'],
    ['link','eCourts Services','','',null,'','https://services.ecourts.gov.in/'],
    ['link','Bar Council of India','','',null,'','https://www.barcouncilofindia.org/']
  ];
  const policies = {
    'Privacy Policy':'The preview uses sample information. Before public launch, the association must publish its approved policy covering data collection, access requests, retention and contact details.',
    'Terms and Conditions':'This evaluation environment illustrates association services. Terms for official use require institutional approval.',
    'Copyright Policy':'Use of published documents and images is subject to the rights and permissions supplied by the association.',
    'Website Security Policy':'The association must approve access, security monitoring, incident response and credential policies before institutional use.',
    'Content Management Policy':'Authorized publishers review office records before publication. Version history records CMS changes.',
    'Website Monitoring Policy':'The office must assign responsibility for uptime, error and security monitoring.',
    'Content Archival Policy':'The office can archive notices and maintains content versions. Publish the approved records-retention schedule before launch.',
    'Accessibility Statement':'The preview uses semantic navigation, labelled forms, print layouts and display controls. Formal acceptance testing and an accessibility contact are pending.',
    'Hyperlinking Policy':'External links support visitors who need related services and remain subject to the linked site’s policies.',
    'Contingency Management Plan':'The technical administrator should establish approved recovery targets, backups, and communications for service interruptions.'
  };
  const statements = Object.entries(defaultPermissions).flatMap(([role,keys]) => keys.map((key) => ['INSERT OR IGNORE INTO role_permissions(role,permission) VALUES(?,?)',role,key]));
  if (isPreview(env)) {
    for (const [title,body] of Object.entries(policies)) records.push(['policy',title,'',body]);
    for (const [type,title,category,body,days,subtitle,url] of records) {
      const date = typeof days === 'number' ? plus(days * 86400000).slice(0,10) : null;
      const entry = {id:'sample-' + type + '-' + randomHex(3),type,title,category,body,event_date:date,subtitle,url,status:'published',published_at:now()};
      const first = contentCommand(entry);
      first[0] = first[0].split(' ON CONFLICT')[0];
      statements.push(first,contentHistory(entry));
    }
    const adminId = 'preview-office-admin';
    statements.push(['INSERT INTO users(id,name,email,password,role,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',adminId,'Preview Office','office@preview.invalid','disabled','superadmin',now(),now()]);
    for (const [i,name] of ['Sample Advocate A','Sample Advocate B','Sample Advocate C'].entries()) {
      const uid = 'preview-member-' + (i + 1);
      statements.push(['INSERT INTO users(id,name,email,password,role,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',uid,name,`member${i + 1}@preview.invalid`,'disabled','advocate',now(),now()]);
      statements.push(['INSERT INTO advocates(user_id,enrollment,category,is_public,updated_at) VALUES(?,?,?,?,?)',uid,`DEMO-ENR-${104+i}`,i === 1 ? 'Senior' : 'General',i < 2 ? 1 : 0,now()]);
      if (i < 2) statements.push(['INSERT INTO memberships(user_id,number,status,expiry,created_at,updated_at) VALUES(?,?,?,?,?,?)',uid,`DEMO-MEM-${104+i}`,'active',plus(240 * 86400000).slice(0,10),now(),now()]);
      const data = await seal(JSON.stringify({enrollment:`DEMO-ENR-${104+i}`,state_bar:'Sample State Bar Council',court:'Sample District Court',note:'Example record for workflow evaluation.'}),env,`preview-app-${i}`);
      statements.push(['INSERT INTO applications(id,user_id,reference,kind,status,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
        `preview-app-${i}`,uid,`DEMO-APP-00${i + 1}`,i === 1 ? 'Membership renewal' : 'New membership',['Approved','Under review','Submitted'][i],data,now(),now()]);
    }
    const complaint = await seal('Sample request about access to the latest membership form.',env,'preview-grievance');
    statements.push(['INSERT INTO grievances(id,user_id,reference,category,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)','preview-grievance','preview-member-1','DEMO-GRV-001','Documents',complaint,'Submitted',now(),now()]);
    statements.push(audit({id:adminId},'Sample records initialized','Preview'));
  }
  try {
    await database.batch([['INSERT INTO settings(key,value,updated_at) VALUES(?,?,?)','_initialized',isPreview(env) ? 'preview' : 'production',now()],
      ...Object.entries(settings).map(([key,value]) => settingCommand(key,value)),...bulkInserts(statements)]);
  } catch (error) {
    if (!(await database.first("SELECT key FROM settings WHERE key='_initialized'"))) throw error;
  }
}


const touchMember = (id,date = now()) => [
  'UPDATE users SET member_updated_at=MAX(COALESCE(member_updated_at,created_at),?) WHERE id=?',date,id
];

function requireMemberAdmin(user) {
  expect(requireUser(user).role === 'superadmin',403,'This action requires a Super Administrator.');
}

async function memberAccount(database,key) {
  const account = await database.first("SELECT id,name FROM users WHERE id=? AND role='advocate' AND id NOT LIKE 'preview-%'",key);
  expect(account,404,'This member account is unavailable.');
  return account;
}

async function memberIndex(database,user,query,inbox = false) {
  requireMemberAdmin(user);
  const date = query.get('before') || '9999';
  const key = query.get('key') || '';
  const rows = inbox
    ? await database.all(`SELECT u.id,u.name,t.last_message_at AS activity FROM member_threads t JOIN users u ON u.id=t.member_id
        WHERE (t.last_message_at,t.member_id)<(?,?) ORDER BY t.last_message_at DESC,t.member_id DESC LIMIT 51`,date,key)
    : await database.all(`SELECT id,name,email,enabled,member_updated_at AS activity FROM users
        WHERE role='advocate' AND id NOT LIKE 'preview-%' AND (member_updated_at,id)<(?,?)
        ORDER BY member_updated_at DESC,id DESC LIMIT 51`,date,key);
  const more = rows.length > 50;
  if (more) rows.pop();
  return {rows,next:more ? {before:rows.at(-1).activity,key:rows.at(-1).id} : null};
}

async function setMemberStatus(database,user,key,data) {
  requireMemberAdmin(user);
  await memberAccount(database,key);
  const enabled = checked(data,'enabled') ? 1 : 0;
  await database.batch([
    ['UPDATE users SET enabled=?,updated_at=? WHERE id=?',enabled,now(),key],
    ...enabled ? [] : [['DELETE FROM sessions WHERE user_id=?',key],['DELETE FROM challenges WHERE user_id=?',key]],
    audit(user,enabled ? 'Member account resumed' : 'Member account paused',key)
  ]);
  return {message:enabled ? 'Member account resumed.' : 'Member account paused.'};
}

async function memberChat(database,user,key,query,data) {
  const admin = Boolean(key);
  let member;
  if (admin) {
    requireMemberAdmin(user);
    member = await memberAccount(database,key);
  } else {
    requireAdvocate(user);
    member = user;
  }
  if (data) {
    const date = now();
    const body = clean(data,'message',2000,true);
    await database.batch([
      ['INSERT INTO member_threads(member_id,last_message_at) VALUES(?,?) ON CONFLICT(member_id) DO UPDATE SET last_message_at=MAX(last_message_at,excluded.last_message_at)',member.id,date],
      ['INSERT INTO member_messages(member_id,from_admin,body,created_at) VALUES(?,?,?,?)',member.id,Number(admin),body,date],
      ...admin ? [] : [touchMember(member.id,date)]
    ]);
    return {message:'Message sent.'};
  }
  const raw = query.get('before');
  const before = raw === null ? Number.MAX_SAFE_INTEGER : Number(raw);
  expect(Number.isSafeInteger(before) && before > 0,422,'Invalid message page.');
  const rows = await database.all('SELECT sequence,from_admin,body,created_at FROM member_messages WHERE member_id=? AND sequence<? ORDER BY sequence DESC LIMIT 51',member.id,before);
  const more = rows.length > 50;
  if (more) rows.pop();
  return {name:member.name,older:more ? rows.at(-1).sequence : null,rows:rows.reverse()};
}

async function memberPaymentLink(database,user,data,admin = false) {
  if (admin) requireMemberAdmin(user);
  else requireAdvocate(user);
  if (!data) {
    const row = await database.first("SELECT value FROM settings WHERE key='member_checkout_url'");
    return {url:row?.value || ''};
  }
  const url = httpsUrl(clean(data,'url',1000));
  await database.batch([settingCommand('member_checkout_url',url),audit(user,'Member payment link updated','Payments')]);
  return {message:'Payment link settings saved.'};
}


const SESSION_HOURS = 10;
const sessionToken = (request) => request.headers.get('cookie')?.match(/(?:^|;\s*)bar_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '';
function cookie(request,token,maxAge) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return `bar_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
async function getUser(database,request) {
  const token = sessionToken(request);
  if (!token) return null;
  const user = await database.first('SELECT u.id,u.name,u.email,u.phone,u.role,u.email_verified,u.phone_verified FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires_at>? AND u.enabled=1',await digest(token),now());
  if (!user || user.id.startsWith('preview-')) return null;
  return userView(database,user);
}
async function createSession(database,request,user) {
  const token = randomHex(32);
  const prior = sessionToken(request);
  const operations = [
    ['DELETE FROM sessions WHERE expires_at<=?',now()],
    ['INSERT INTO sessions(token,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND password=? AND enabled=1',await digest(token),plus(SESSION_HOURS * 3600000),user.id,user.password],
    audit(user,'Signed in','Account')
  ];
  if (prior) operations.unshift(['DELETE FROM sessions WHERE token=?',await digest(prior)]);
  const writes = await database.batch(operations);
  expect(writes[prior ? 2 : 1]?.meta?.changes,401,'The account changed. Sign in again.');
  return {user:await userView(database,user),cookie:cookie(request,token,SESSION_HOURS * 3600)};
}
async function rate(database,request,key,maximum = 10,identifier = '',seconds = 900) {
  const address = request.headers.get('cf-connecting-ip') || request.headers.get('x-portal-ip') || 'local';
  const bucket = Math.floor(Date.now() / (seconds * 1000));
  const hash = await digest([key,address,identifier.toLowerCase()].join('|'));
  const entry = await database.first('INSERT INTO rate_limits(key,window,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END,window=excluded.window RETURNING attempts',hash,bucket);
  expect(entry && entry.attempts <= maximum,429,'Too many requests. Please try again later.');
}
function unique(error) { return /unique constraint|SQLITE_CONSTRAINT_UNIQUE/i.test(error.message); }
async function createMemberAccount(database,env,actor,data) {
  requireMemberAdmin(actor);
  const name = clean(data,'name',120,true);
  const email = emailOf(data);
  const phone = phoneOf(data);
  const password = await passwordHash(passwordOf(data),env);
  const key = id();
  const date = now();
  try {
    await database.batch([
      ["INSERT INTO users(id,name,email,phone,password,role,created_at,updated_at,member_updated_at) VALUES(?,?,?,?,?,'advocate',?,?,?)",key,name,email,phone,password,date,date,date],
      ['INSERT INTO advocates(user_id,updated_at) VALUES(?,?)',key,date],
      audit(actor,'Member account created',key)
    ]);
  } catch (error) {
    if (unique(error)) expect(false,409,'This email is already registered.');
    throw error;
  }
  return {message:'Member account created.',id:key,email};
}

async function changeMemberPassword(database,request,env,user,data) {
  requireAdvocate(user);
  await rate(database,request,'member-password',8,user.id);
  const row = await database.first('SELECT password FROM users WHERE id=? AND enabled=1',user.id);
  const raw = valueOf(data,'current_password');
  expect(typeof raw === 'string' && raw.length <= 128 && row && constantEqual(await passwordHash(raw,env,row.password.split(':')[1]),row.password),422,'The current password is incorrect.');
  const next = await passwordHash(passwordOf(data),env);
  const token = await digest(sessionToken(request));
  const date = now();
  const match = 'EXISTS (SELECT 1 FROM users WHERE id=? AND enabled=1 AND password=?)';
  const writes = await database.batch([
    [`DELETE FROM sessions WHERE user_id=? AND token<>? AND ${match}`,user.id,token,user.id,row.password],
    [`DELETE FROM challenges WHERE user_id=? AND kind='recovery' AND ${match}`,user.id,user.id,row.password],
    ['UPDATE users SET password=?,updated_at=?,member_updated_at=MAX(COALESCE(member_updated_at,created_at),?) WHERE id=? AND enabled=1 AND password=?',next,date,date,user.id,row.password]
  ]);
  expect(writes[2]?.meta?.changes,409,'The account changed. Sign in and try again.');
  return {message:'Password updated. Other sessions were signed out.'};
}
async function validateOtp(user,code,env) {
  if (!user?.otp || !/^\d{6}$/.test(code)) return 0;
  const current = Math.floor(Date.now() / 30000);
  const seed = await unseal(user.otp,env,user.id);
  for (const interval of [current,current-1,current+1]) {
    if (interval > user.last_otp && constantEqual(code,await totp(seed,interval))) return interval;
  }
  return 0;
}
async function signIn(database,request,env,data) {
  const office = checked(data,'office');
  const login = office ? emailOf(data) : clean(data,'login',254).toLowerCase() || emailOf(data);
  const isId = !office && /^[0-9a-f-]{36}$/.test(login);
  await rate(database,request,'login-network',300);
  const raw = valueOf(data,'password');
  const password = typeof raw === 'string' && raw.length <= 128 ? raw : '';
  const user = await database.first(isId ? "SELECT * FROM users WHERE id=? AND role='advocate'" : 'SELECT * FROM users WHERE email=? COLLATE NOCASE',login);
  await rate(database,request,'login-identity',8,user?.id || login);
  const hash = await passwordHash(password,env,user?.password?.split(':')[1] || '0'.repeat(32));
  expect(user?.enabled && !user.id.startsWith('preview-') && constantEqual(hash,user.password),401,'Email, password or authenticator code is incorrect.');
  const isOffice = user.role !== 'advocate';
  expect(isOffice === office,401,'Use the sign-in page for your account type.');
  if (isOffice) {
    const interval = await validateOtp(user,clean(data,'otp',6),env);
    expect(interval,401,'Email, password or authenticator code is incorrect.');
    const applied = await database.first('UPDATE users SET last_otp=? WHERE id=? AND last_otp<? RETURNING id',interval,user.id,interval);
    expect(applied,401,'This authenticator code was already used. Wait for the next code.');
  }
  return createSession(database,request,user);
}
async function signOut(database,request,user) {
  const token = sessionToken(request);
  if (token) await database.batch([['DELETE FROM sessions WHERE token=?',await digest(token)],audit(user,'Signed out','Account')]);
  return {message:'Signed out.',cookie:cookie(request,'',0)};
}
function challengeCommand(user,kind,token,expiry) {
  return ['INSERT INTO challenges(token,user_id,kind,expires_at) VALUES(?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at',token,user.id,kind,expiry];
}
async function recovery(database,request,env,data) {
  const email = emailOf(data);
  await rate(database,request,'recovery-network',12);
  await rate(database,request,'recovery',3,email);
  const result = {message:'If the account is eligible, a password reset link will be sent.'};
  const user = await database.first("SELECT * FROM users WHERE email=? AND enabled=1 AND role='advocate'",email);
  if (!user || user.id.startsWith('preview-') || (isPreview(env) && env.TEST_PREVIEW_RECOVERY !== true)) return result;
  const token = randomHex(24);
  const operation = challengeCommand(user,'recovery',await digest(token),plus(30 * 60000));
  await database.run(...operation);
  if (isPreview(env)) return {...result,preview_token:token};
  const url = (env.PORTAL_ORIGIN || new URL(request.url).origin) + '/#/reset?token=' + token;
  await delivery(env,'email',user.email,'Password reset link','Use this link within 30 minutes to reset your password: ' + url);
  return result;
}
async function reset(database,request,env,data) {
  await rate(database,request,'reset',12);
  const hash = await digest(clean(data,'token',100,true));
  const challenge = await database.first("SELECT user_id FROM challenges WHERE token=? AND kind='recovery' AND expires_at>?",hash,now());
  expect(challenge,422,'The password reset link has expired or is invalid.');
  const password = await passwordHash(passwordOf(data),env);
  const statements = [
    ["UPDATE users SET password=?,updated_at=?,member_updated_at=MAX(COALESCE(member_updated_at,created_at),?) WHERE id=? AND enabled=1 AND role='advocate' AND EXISTS (SELECT 1 FROM challenges WHERE token=? AND expires_at>?)",password,now(),now(),challenge.user_id,hash,now()],
    ['DELETE FROM sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM challenges WHERE token=?)',challenge.user_id,hash],
    ['DELETE FROM challenges WHERE token=?',hash],
    audit({id:challenge.user_id},'Password reset',challenge.user_id)
  ];
  const results = await database.batch(statements);
  expect(results[0]?.meta?.changes,409,'The reset link was already used.');
  return {message:'Password updated.'};
}
async function staffAccount(database,env,actor,data,bootstrap = false) {
  const name = clean(data,'name',120,true);
  const email = emailOf(data);
  const role = bootstrap ? 'superadmin' : choice(clean(data,'role'),['president','secretary','staff','superadmin']);
  const userId = id();
  const seed = otpKey();
  const password = await passwordHash(passwordOf(data),env);
  const encrypted = await seal(seed,env,userId);
  const sql = bootstrap
    ? "INSERT INTO users(id,name,email,password,role,otp,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM users WHERE role='superadmin' AND id NOT LIKE 'preview-%')"
    : 'INSERT INTO users(id,name,email,password,role,otp,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)';
  try {
    const writes = await database.batch([
      [sql,userId,name,email,password,role,encrypted,now(),now()],
      audit(actor,'Office account created',userId)
    ]);
    expect(writes[0]?.meta?.changes,409,'An administrator account is already configured.');
  } catch (error) {
    if (unique(error)) expect(false,409,'This email address is already in use.');
    throw error;
  }
  return {message:'Office account created.',authenticator_key:seed};
}

async function adminMemberPassword(database,env,actor,key,data) {
  requireMemberAdmin(actor);
  const row = await database.first("SELECT id FROM users WHERE id=? AND role='advocate' AND id NOT LIKE 'preview-%'",key);
  expect(row,404,'This member account is unavailable.');
  const password = await passwordHash(passwordOf(data),env);
  await database.batch([
    ['UPDATE users SET password=?,updated_at=? WHERE id=?',password,now(),key],
    ['DELETE FROM sessions WHERE user_id=?',key],
    ['DELETE FROM challenges WHERE user_id=?',key],
    audit(actor,'Temporary member password set',key)
  ]);
  return {message:'Temporary password set. Existing sessions were signed out.'};
}


const pdfText = (value) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^ -~]/g,'?').replace(/[\\()]/g,'\\$&');
function fold(value,width = 93) {
  return String(value ?? '').split(/\r?\n/).flatMap((paragraph) => {
    const result = [];
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (line && line.length + word.length + 1 > width) { result.push(line); line = ''; }
      if (word.length > width) {
        for (let i = 0; i < word.length; i += width) result.push(word.slice(i,i + width));
      } else line += (line ? ' ' : '') + word;
    }
    result.push(line);
    return result;
  });
}
function qrPaint(value) {
  const qr = new QRCode(-1,QRLevel.M);
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const unit = 98 / count;
  const output = ['1 g 432 44 114 114 re f', '0 g'];
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
    if (qr.isDark(row,col)) output.push(`${(440 + col * unit).toFixed(3)} ${(52 + (count - 1 - row) * unit).toFixed(3)} ${(unit + .01).toFixed(3)} ${(unit + .01).toFixed(3)} re f`);
  }
  return output.join('\n');
}
function makePdf(issuer,title,lines,{url,preview = false,fillable = false} = {}) {
  const escaped = [issuer,title];
  const body = lines.flatMap((line) => fold(line));
  const pages = [];
  while (body.length || !pages.length) pages.push(body.splice(0,url || fillable ? 34 : 42));
  const objects = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const children = [];
  for (let p = 0; p < pages.length; p++) {
    const text = pages[p];
    const stream = ['0.05 0.11 0.18 rg 0 741 595 101 re f', '0.88 0.73 0.47 rg 0 738 595 3 re f',
      `BT /F2 11 Tf 1 g 48 800 Td (${pdfText(escaped[0])}) Tj ET`];
    const titleLines = fold(escaped[1],51).slice(0,2);
    titleLines.forEach((line,i) => stream.push(`BT /F2 20 Tf 1 g 48 ${769-i*22} Td (${pdfText(line)}) Tj ET`));
    if (preview) stream.push('BT /F2 9 Tf 0.54 0.27 0.12 rg 48 706 Td (PRIVATE PREVIEW - SAMPLE DOCUMENT) Tj ET');
    text.forEach((line,index) => stream.push(`BT /F1 10.5 Tf 0.12 0.19 0.28 rg 48 ${686 - 14 * index} Td (${pdfText(line)}) Tj ET`));
    if (url && p === 0) stream.push(qrPaint(url), 'BT /F1 8 Tf 0.12 0.19 0.28 rg 433 36 Td (Scan to verify this record) Tj ET');
    stream.push(`BT /F1 8 Tf 0.25 g 48 34 Td (Page ${p+1} of ${pages.length}) Tj ET`);
    const bytes = stream.join('\n') + '\n';
    const pageId = objects.length + 1;
    children.push(pageId + ' 0 R');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId+1} 0 R >>`,
      `<< /Length ${bytes.length} >>\nstream\n${bytes}endstream`);
  }
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Count ${children.length} /Kids [${children.join(' ')}] >>`;
  let output = '%PDF-1.4\n';
  const offsets = [0];
  for (const [idx,obj] of objects.entries()) {
    offsets.push(output.length);
    output += `${idx+1} 0 obj\n${obj}\nendobj\n`;
  }
  const xpos = output.length;
  output += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const byte of offsets.slice(1)) output += String(byte).padStart(10,'0') + ' 00000 n \n';
  return output + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xpos}\n%%EOF\n`;
}
function csv(rows) {
  const protect = (value) => /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
  return '\ufeff' + rows.map((row) => row.map((value) => '"' + protect(String(value ?? '')).replaceAll('"','""') + '"').join(',')).join('\r\n');
}
function parseCsv(content) {
  const rows = [];
  let line = [];
  let cell = '';
  let quoting = false;
  content = content.replace(/^\ufeff/,'');
  for (let a = 0; a < content.length; a++) {
    const char = content[a];
    if (char === '"') {
      if (quoting && content[a+1] === '"') { cell += '"'; a++; }
      else quoting = !quoting;
    } else if (char === ',' && !quoting) { line.push(cell); cell = ''; }
    else if (char === '\n' && !quoting) { line.push(cell.replace(/\r$/,'')); rows.push(line); line = []; cell = ''; }
    else cell += char;
  }
  if (quoting) return [];
  if (cell || line.length) rows.push([...line,cell]);
  const header = rows.shift()?.map((x) => x.trim().toLowerCase());
  if (!header || new Set(header).size !== header.length) return [];
  return rows.filter((row) => row.some((cell) => cell !== '')).map((row) => Object.fromEntries(header.map((key,i) => [key,row[i]?.trim() || ''])));
}
const xml = (value) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,(c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const crcTable = Array.from({length:256},(_,i) => {
  let crc = i;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  return crc;
});
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ -1) >>> 0;
}
function zip(files) {
  const chunks = [], directory = [];
  let pointer = 0, dirSize = 0;
  for (const [file,content] of Object.entries(files)) {
    const name = enc.encode(file), bytes = enc.encode(content), checksum = crc32(bytes);
    const record = new Uint8Array(30 + name.length);
    const local = new DataView(record.buffer);
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(12,33,true);
    local.setUint32(14,checksum,true);
    local.setUint32(18,bytes.length,true);
    local.setUint32(22,bytes.length,true);
    local.setUint16(26,name.length,true);
    record.set(name,30);
    const entry = new Uint8Array(46 + name.length);
    const central = new DataView(entry.buffer);
    central.setUint32(0,0x02014b50,true);
    central.setUint16(4,20,true);
    central.setUint16(6,20,true);
    central.setUint16(14,33,true);
    central.setUint32(16,checksum,true);
    central.setUint32(20,bytes.length,true);
    central.setUint32(24,bytes.length,true);
    central.setUint16(28,name.length,true);
    central.setUint32(42,pointer,true);
    entry.set(name,46);
    chunks.push(record,bytes);
    directory.push(entry);
    pointer += record.length + bytes.length;
    dirSize += entry.length;
  }
  const finish = new Uint8Array(22);
  const end = new DataView(finish.buffer);
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,directory.length,true);
  end.setUint16(10,directory.length,true);
  end.setUint32(12,dirSize,true);
  end.setUint32(16,pointer,true);
  const output = new Uint8Array(pointer + dirSize + 22);
  let pos = 0;
  for (const chunk of [...chunks,...directory,finish]) { output.set(chunk,pos); pos += chunk.length; }
  return output;
}
function xlsx(rows) {
  const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const part = 'http://schemas.openxmlformats.org/package/2006';
  const data = rows.map((row,i) => `<row r="${i+1}">${row.map((value,j) => {
    const ref = String.fromCharCode(65+j) + (i+1);
    return typeof value === 'number' && Number.isFinite(value) ? `<c r="${ref}"><v>${value}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return zip({
    '[Content_Types].xml':`<Types xmlns="${part}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels':`<Relationships xmlns="${part}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`<workbook xmlns="${spreadsheet}" xmlns:r="${rel}"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':`<Relationships xmlns="${part}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${spreadsheet}"><sheetData>${data}</sheetData></worksheet>`
  });
}


const applicationKinds = ['New membership','Membership renewal','Profile update','No-dues certificate','Identity card'];
const grievanceCategories = ['Membership','Payment','Office service','Documents','Other'];
const grievanceStatuses = ['Submitted','Under review','Assigned','Awaiting information','Resolved','Closed','Rejected'];
const workflowPermission = {application:'applications',grievance:'grievances'};
const modifiable = ['Submitted','Under review','Correction requested'];
function changed(result) { expect(result?.meta?.changes,409,'This record changed while you were working. Refresh and try again.'); }
function canReview(user,permission,assignee) {
  return user?.role !== 'advocate' && authorized(user,permission) && (user.role !== 'staff' || !assignee || assignee === user.id);
}
function canReadRecord(user,permission,record) {
  return Boolean(user && (record.user_id === user.id || canReview(user,permission,record.assignee)));
}
const updateApplication = (actor,key,status,message) =>
  ['INSERT INTO application_updates(id,application_id,actor_id,status,message,created_at) VALUES(?,?,?,?,?,?)',id(),key,actor.id,status,message,now()];
const updateGrievance = (actor,key,status,message,internal = false) =>
  ['INSERT INTO grievance_updates(id,grievance_id,actor_id,status,message,internal,created_at) VALUES(?,?,?,?,?,?,?)',id(),key,actor.id,status,message,internal ? 1 : 0,now()];
async function recordOf(database,user,env,kind,key) {
  requireUser(user);
  const source = kind === 'application' ? 'applications' : 'grievances';
  const record = await database.first(`SELECT a.*,u.name FROM ${source} a JOIN users u ON u.id=a.user_id WHERE a.id=?`,key);
  expect(record && canReadRecord(user,workflowPermission[kind],record),404,'This record is unavailable.');
  const fileQuery = database.all('SELECT id,name,mime,size FROM files WHERE parent_type=? AND parent_id=? ORDER BY created_at',kind,key);
  if (kind === 'application') {
    record.data = JSON.parse(await unseal(record.data,env,record.id));
    record.history = await database.all('SELECT status,message,created_at FROM application_updates WHERE application_id=? ORDER BY created_at DESC',key);
  } else {
    record.description = await unseal(record.description,env,record.id);
    record.history = await database.all('SELECT status,message,created_at,internal FROM grievance_updates WHERE grievance_id=? AND (?=1 OR internal=0) ORDER BY created_at DESC',key,user.role === 'advocate' ? 0 : 1);
  }
  record.files = await fileQuery;
  return record;
}
async function assigneeOf(database,data) {
  const value = clean(data,'assignee',80);
  if (!value) return null;
  expect(await database.first("SELECT id FROM users WHERE id=? AND role<>'advocate' AND enabled=1",value),422,'Select an authorized office account.');
  return value;
}
async function applicationData(database,data,kind) {
  const details = {};
  for (const [key,size] of Object.entries({
    enrollment:80,state_bar:120,court:120,note:3000,requested_name:120,requested_category:80
  })) {
    const required = kind === 'New membership' && ['enrollment','state_bar','court'].includes(key);
    const value = clean(data,key,size,required);
    if (value) details[key] = value;
  }
  const optional = (await getSettings(database)).registration_fields?.split(',').map((x) => x.trim()) || [];
  for (const key of optional) {
    if (['parent_name','gender','permanent_address','present_address'].includes(key)) {
      const value = clean(data,key,500);
      if (value) details[key] = value;
    }
    if (['dob','enrollment_date'].includes(key)) {
      const date = dateOnly(clean(data,key,10));
      if (date) {
        expect(date <= today(),422,'Enter a date on or before today.');
        details[key] = date;
      }
    }
  }
  return details;
}
async function submitApplication(database,env,ctx,user,data,priorId) {
  requireAdvocate(user);
  const prior = priorId ? await database.first('SELECT * FROM applications WHERE id=? AND user_id=?',priorId,user.id) : null;
  if (priorId) expect(prior?.status === 'Correction requested',409,'This application is unavailable or cannot be resubmitted.');
  const kind = prior?.kind || choice(clean(data,'kind'),applicationKinds);
  const membership = await database.first('SELECT * FROM memberships WHERE user_id=?',user.id);
  if (kind === 'New membership') expect(!membership,409,'A membership record already exists for this account.');
  if (['Membership renewal','No-dues certificate','Identity card'].includes(kind)) expect(membership,422,'An existing membership is required for this service.');
  const settings = await getSettings(database);
  if (!isPreview(env)) expect(user.email_verified && user.phone_verified,422,'Verify your email and mobile number in your profile before submitting an application.');
  const key = prior?.id || id();
  const ref = prior?.reference || reference('APP');
  const stamp = now();
  const details = await applicationData(database,data,kind);
  const encrypted = await seal(JSON.stringify(details),env,key);
  const file = await stageFile(env,data,user,'application',key);
  const msg = prior ? 'Application resubmitted for office review.' : settings.notification_submission || 'Your application was received by the office.';
  const duplicates = "SELECT 1 FROM applications WHERE user_id=? AND kind=? AND status IN('Submitted','Under review','Correction requested')";
  const commands = [
    prior ? ["UPDATE applications SET status='Submitted',data=?,updated_at=? WHERE id=? AND status='Correction requested' AND updated_at=?",encrypted,stamp,key,prior.updated_at]
      : [`INSERT INTO applications(id,user_id,reference,kind,status,data,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (${duplicates})`,key,user.id,ref,kind,'Submitted',encrypted,stamp,stamp,user.id,kind],
    ...file ? [file.command] : [],
    updateApplication(user,key,'Submitted',msg),
    notification(user.id,prior ? 'Application resubmitted' : 'Application received',`${ref} · ${msg}`),
    audit(user,prior ? 'Application resubmitted' : 'Application submitted',ref)
  ];
  // An unsuccessful conditional INSERT cannot add a history row due to its foreign key.
  const blocked = !prior && await database.first(duplicates,user.id,kind);
  if (blocked && file) await env.BUCKET.delete(file.id).catch(() => {});
  expect(!blocked,409,'An application of this type is already awaiting review.');
  await withFile(env,file,async () => {
    const result = await database.batch(commands);
    changed(result[0]);
  });
  sendNotice(env,ctx,user,'Application received',`${ref} · ${msg}`);
  return {id:key,reference:ref,message:msg};
}
async function reviewApplication(database,env,ctx,user,key,data) {
  requireStaff(user,'applications');
  const item = await recordOf(database,user,env,'application',key);
  expect(modifiable.includes(item.status),409,'This application has already been decided.');
  const status = choice(clean(data,'status'),['Under review','Correction requested','Approved','Rejected']);
  const message = clean(data,'message',3000,['Correction requested','Rejected'].includes(status));
  const verification = choice(clean(data,'verification'),['','Verified','Unable to verify']);
  const expiry = dateOnly(clean(data,'expiry',10));
  const assignee = await assigneeOf(database,data);
  const stamp = now();
  const person = await database.first('SELECT * FROM users WHERE id=?',item.user_id);
  const details = item.data;
  const directoryApproved = checked(data,'is_public') ? 1 : 0;
  if (status === 'Approved' && item.kind === 'New membership') {
    expect(verification === 'Verified',422,'Record enrollment verification before approving membership.');
    expect(details.enrollment,422,'The application is missing an enrollment number.');
    expect(!await database.first('SELECT 1 FROM advocates WHERE enrollment=? AND user_id<>?',details.enrollment,item.user_id),409,'This enrollment number belongs to another record.');
  }
  if (status === 'Approved' && item.kind === 'Membership renewal') expect(expiry && expiry >= today(),422,'Enter a new future expiry date.');
  const guard = 'EXISTS (SELECT 1 FROM applications WHERE id=? AND updated_at=?)';
  const guardArgs = [key,stamp];
  const statements = [
    ['UPDATE applications SET status=?,assignee=?,verification=?,updated_at=? WHERE id=? AND updated_at=?',status,assignee,verification,stamp,key,item.updated_at]
  ];
  if (status === 'Approved' && item.kind === 'New membership') {
    statements.push(
      [`UPDATE advocates SET enrollment=?,state_bar=?,court=?,is_public=?,updated_at=? WHERE user_id=? AND ${guard}`,details.enrollment,details.state_bar || '',details.court || '',directoryApproved,stamp,item.user_id,...guardArgs],
      [`INSERT INTO memberships(user_id,number,status,expiry,created_at,updated_at) SELECT ?,?,?,?,?,? WHERE ${guard} ON CONFLICT(user_id) DO NOTHING`,item.user_id,reference('MEM'),'active',expiry,stamp,stamp,...guardArgs]
    );
  }
  if (status === 'Approved' && item.kind === 'Membership renewal') statements.push(
    [`UPDATE memberships SET status='active',expiry=?,updated_at=? WHERE user_id=? AND ${guard}`,expiry,stamp,item.user_id,...guardArgs]
  );
  if (status === 'Approved' && item.kind === 'Profile update') {
    if (details.requested_name) statements.push([`UPDATE users SET name=?,updated_at=? WHERE id=? AND ${guard}`,details.requested_name,stamp,item.user_id,...guardArgs]);
    if (details.requested_category) statements.push([`UPDATE advocates SET category=?,updated_at=? WHERE user_id=? AND ${guard}`,details.requested_category,stamp,item.user_id,...guardArgs]);
  }
  const settings = await getSettings(database);
  const title = 'Application ' + status.toLowerCase();
  const msg = message || settings.notification_review || status + '.';
  const update = updateApplication(user,key,status,msg);
  update[0] = `INSERT INTO application_updates(id,application_id,actor_id,status,message,created_at) SELECT ?,?,?,?,?,? WHERE ${guard}`;
  update.push(...guardArgs);
  const notice = notification(item.user_id,title,`${item.reference} · ${msg}`);
  notice[0] = `INSERT INTO notifications(id,user_id,title,body,created_at) SELECT ?,?,?,?,? WHERE ${guard}`;
  notice.push(...guardArgs);
  const event = audit(user,'Application ' + status.toLowerCase(),item.reference);
  event[0] = `INSERT INTO audit(id,actor_id,action,target,created_at) SELECT ?,?,?,?,? WHERE ${guard}`;
  event.push(...guardArgs);
  const kind = {
    'New membership':'Membership certificate','Membership renewal':'Renewal certificate','No-dues certificate':'No-dues certificate','Identity card':'Identity card'
  }[item.kind];
  if (status === 'Approved' && kind && (isPreview(env) || settings.signatory)) {
    const issued = buildDocument(person,settings,kind,'Approved through application ' + item.reference,item.id);
    statements.push(documentCommand(issued,guard,guardArgs));
    event[3] += ' and document issued';
  }
  const results = await database.batch([...statements,update,notice,event]);
  changed(results[0]);
  sendNotice(env,ctx,person,title,`${item.reference} · ${msg}`);
  return {message:'Application decision saved.'};
}
async function submitGrievance(database,env,ctx,user,data) {
  requireAdvocate(user);
  const category = choice(clean(data,'category'),grievanceCategories);
  const key = id();
  const ref = reference('GRV');
  const description = await seal(clean(data,'description',5000,true),env,key);
  const file = await stageFile(env,data,user,'grievance',key);
  const message = 'The office received your grievance.';
  await withFile(env,file,() => database.batch([
    ['INSERT INTO grievances(id,user_id,reference,category,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',key,user.id,ref,category,description,'Submitted',now(),now()],
    ...file ? [file.command] : [],
    updateGrievance(user,key,'Submitted',message),
    notification(user.id,'Grievance received',ref + ' · ' + message),audit(user,'Grievance submitted',ref)
  ]));
  sendNotice(env,ctx,user,'Grievance received',ref + ' · ' + message);
  return {id:key,reference:ref,message};
}
async function updateGrievanceRecord(database,env,ctx,user,key,data,review) {
  if (review) requireStaff(user,'grievances'); else requireAdvocate(user);
  const item = await recordOf(database,user,env,'grievance',key);
  const message = clean(data,'message',5000,!review);
  if (!review) {
    expect(['Awaiting information','Resolved','Closed'].includes(item.status),409,'The office has not requested feedback or more information.');
    const file = await stageFile(env,data,user,'grievance',key);
    const status = item.status === 'Awaiting information' ? 'Under review' : item.status;
    await withFile(env,file,() => database.batch([
      ['UPDATE grievances SET status=?,updated_at=? WHERE id=?',status,now(),key],
      ...file ? [file.command] : [],
      updateGrievance(user,key,status,message),
      audit(user,'Advocate replied to grievance',item.reference)
    ]));
    return {message:'Your reply was recorded.'};
  }
  const status = choice(clean(data,'status'),grievanceStatuses);
  const assignee = await assigneeOf(database,data);
  const internal = clean(data,'internal',5000);
  expect(status !== 'Assigned' || assignee,422,'Choose a staff member before assigning a grievance.');
  expect(!['Resolved','Rejected','Awaiting information'].includes(status) || message,422,'Enter a resolution or message for the applicant.');
  const settings = await getSettings(database);
  const update = message || settings.notification_grievance || `Status updated to ${status.toLowerCase()}.`;
  await database.batch([
    ['UPDATE grievances SET status=?,assignee=?,updated_at=? WHERE id=?',status,assignee,now(),key],updateGrievance(user,key,status,update),
    ...internal ? [updateGrievance(user,key,status,internal,true)] : [],
    notification(item.user_id,'Grievance updated',item.reference + ' · ' + update),audit(user,'Grievance ' + status.toLowerCase(),item.reference)
  ]);
  sendNotice(env,ctx,await database.first('SELECT * FROM users WHERE id=?',item.user_id),'Grievance updated',item.reference + ' · ' + update);
  return {message:'Grievance update saved.'};
}
async function appointment(database,user,data,key) {
  if (!key) {
    requireAdvocate(user);
    const date = dateOnly(clean(data,'requested_date',10,true));
    expect(date >= today(),422,'Choose a date from today onward.');
    const purpose = clean(data,'purpose',2000,true);
    const ref = reference('APT');
    await database.batch([
      ['INSERT INTO appointments(id,user_id,reference,purpose,requested_date,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',id(),user.id,ref,purpose,date,'Requested',now(),now()],
      audit(user,'Appointment requested',ref)
    ]);
    return {reference:ref,message:'Your appointment request was received.'};
  }
  requireStaff(user,'appointments');
  const item = await database.first('SELECT * FROM appointments WHERE id=?',key);
  expect(item,404,'This appointment is unavailable.');
  const status = choice(clean(data,'status'),['Requested','Confirmed','Declined','Completed']);
  const note = clean(data,'note',2000);
  await database.batch([
    ['UPDATE appointments SET status=?,note=?,updated_at=? WHERE id=?',status,note,now(),key],
    notification(item.user_id,'Appointment ' + status.toLowerCase(),item.reference + (note ? ' · ' + note : '')),
    audit(user,'Appointment ' + status.toLowerCase(),item.reference)
  ]);
  return {message:'Appointment updated.'};
}
function buildDocument(person,settings,kind,note = '',sourceId = null) {
  return {id:id(),uid:person.id,sourceId,number:reference(kind === 'Payment receipt' ? 'RCT' : 'DOC'),token:randomHex(18),kind,note,
    holder:person.name,issuer:settings.name || 'District Court Bar Association',signatory:settings.signatory || '',footer:settings.document_footer || '',created:now()};
}
function documentCommand(doc,guard = '',args = []) {
  const row = [doc.id,doc.uid,doc.sourceId,doc.number,doc.token,doc.kind,'valid',doc.note,doc.holder,doc.issuer,doc.signatory,doc.footer,doc.created,doc.created];
  const values = guard ? 'SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ' + guard : 'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
  return ['INSERT INTO documents(id,user_id,source_id,number,token,kind,status,note,holder,issuer,signatory,footer,created_at,updated_at) ' + values,...row,...args];
}
async function issueDocument(database,env,user,data) {
  requireStaff(user,'documents');
  const person = await database.first("SELECT id,name FROM users WHERE id=? AND role='advocate' AND enabled=1",clean(data,'user_id',80,true));
  expect(person,422,'Select an advocate account.');
  const kind = choice(clean(data,'kind'),documentKinds);
  expect(checked(data,'consent'),422,'Confirm authorization before issuing the document.');
  const settings = await getSettings(database);
  expect(isPreview(env) || settings.signatory,409,'Configure an authorized signatory before issuing documents.');
  if (kind !== 'Official letter') expect(await database.first('SELECT user_id FROM memberships WHERE user_id=?',person.id),422,'This document requires a membership record.');
  const item = buildDocument(person,settings,kind,clean(data,'note',2500));
  await database.batch([documentCommand(item),notification(person.id,'Document issued',item.number + ' · ' + kind),audit(user,'Document issued',item.number)]);
  return {message:'Document issued.'};
}
async function revokeDocument(database,user,key,data) {
  requireStaff(user,'documents');
  const item = await database.first('SELECT * FROM documents WHERE id=?',key);
  expect(item?.status === 'valid',404,'This document is unavailable or already revoked.');
  const reason = clean(data,'reason',1500,true);
  await database.batch([
    ["UPDATE documents SET status='revoked',revoked_reason=?,updated_at=? WHERE id=?",reason,now(),key],
    notification(item.user_id,'Document revoked',item.number + ' · ' + reason),audit(user,'Document revoked',item.number)
  ]);
  return {message:'Document revoked.'};
}


const contentTypes = ['notice','download','officer','committee','event','gallery','about','faq','link','policy','meeting','archive'];
const visibleContent = "(status IN ('published','archived') OR (status='scheduled' AND published_at<=?))";
async function publicEntries(database) {
  return database.all(`SELECT id,type,title,category,subtitle,body,event_date,published_at,status,url,file_id,created_at FROM content
    WHERE ${visibleContent} AND type<>'archive' AND (status<>'archived' OR type='notice')
    ORDER BY CASE WHEN event_date IS NULL THEN 1 ELSE 0 END,event_date DESC,updated_at DESC LIMIT 800`,now());
}
async function publicEntry(database,type,id) {
  return database.first(`SELECT * FROM content WHERE id=? AND type=? AND ${visibleContent}`,id,type,now());
}
async function directoryOf(database,key,q = '',category = '') {
  const base = " FROM advocates a JOIN users u ON u.id=a.user_id JOIN memberships m ON m.user_id=u.id WHERE a.is_public=1 AND u.enabled=1 AND m.status='active'";
  const projection = 'SELECT u.id,u.name,a.enrollment,a.category,m.number AS membership';
  if (key) {
    const member = await database.first(projection + base + ' AND u.id=?',key);
    expect(member,404,'This directory entry is unavailable.');
    return {member};
  }
  const term = '%' + q.toLowerCase().slice(0,120) + '%';
  const members = await database.all(projection + base + " AND (?='' OR a.category=?) AND (LOWER(u.name) LIKE ? OR LOWER(a.enrollment) LIKE ? OR LOWER(m.number) LIKE ?) ORDER BY u.name LIMIT 150",category,category,term,term,term);
  const categories = (await database.all('SELECT DISTINCT a.category' + base + ' ORDER BY a.category')).map((x) => x.category).filter(Boolean);
  return {members,categories};
}

async function officeDashboard(database,user,enabled) {
  requireStaff(user);
  const permission = (key,fn) => authorized(user,key) ? fn() : Promise.resolve([]);
  const staffScope = user.role === 'staff' ? ' AND (a.assignee IS NULL OR a.assignee=?)' : '';
  const staffArgs = staffScope ? [user.id] : [];
  const rows = (sql,...values) => database.all(sql, ...values);
  const options = [
    ['members','members', () => rows("SELECT u.id,u.name,u.email,a.enrollment,a.category,a.is_public,m.number,m.status,m.expiry FROM users u JOIN advocates a ON a.user_id=u.id LEFT JOIN memberships m ON m.user_id=u.id WHERE u.role='advocate' ORDER BY u.name LIMIT 500")],
    ['applications','applications', () => rows("SELECT a.id,a.reference,a.kind,a.status,a.updated_at,u.name FROM applications a JOIN users u ON u.id=a.user_id WHERE 1=1" + staffScope + " ORDER BY a.updated_at DESC LIMIT 500",...staffArgs)],
    ['grievances','grievances', () => rows("SELECT a.id,a.reference,a.category,a.status,a.updated_at FROM grievances a WHERE 1=1" + staffScope + " ORDER BY a.updated_at DESC LIMIT 500",...staffArgs)],
    ['content','content', () => rows('SELECT * FROM content ORDER BY updated_at DESC LIMIT 500')],
    ['advocate_uploads','applications', () => rows("SELECT f.id,f.name,f.size,f.created_at,u.name AS advocate_name,u.email AS advocate_email FROM files f JOIN users u ON u.id=f.owner_id WHERE f.parent_type='advocate_submission' ORDER BY f.created_at DESC,f.id DESC LIMIT 500")],
    ['member_credentials','documents', () => rows("SELECT f.id,f.name,f.size,f.created_at,u.name AS advocate_name,u.email AS advocate_email FROM files f JOIN users u ON u.id=f.parent_id WHERE f.parent_type='member_credential' ORDER BY f.created_at DESC,f.id DESC LIMIT 500")],
    ['enquiries','content', () => rows('SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 150')],
    ['appointments','appointments', () => rows('SELECT a.*,u.name FROM appointments a JOIN users u ON u.id=a.user_id ORDER BY a.updated_at DESC LIMIT 500')],
    ['documents','documents', () => rows('SELECT id,number,token,kind,status,created_at FROM documents ORDER BY created_at DESC LIMIT 500')],
    ['payments','payments', () => rows('SELECT id,reference,kind,amount,status,created_at FROM payments ORDER BY created_at DESC LIMIT 500')],
    ['audit','audit', () => rows('SELECT a.action,a.target,a.created_at,u.name AS actor_name FROM audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 500')],
    ['staff_accounts','settings', () => rows("SELECT id,name,email,role,enabled FROM users WHERE role<>'advocate' ORDER BY name")],
    ['assignees',null, () => rows("SELECT id,name FROM users WHERE role<>'advocate' AND enabled=1 ORDER BY name")],
    ['role_rows','settings', () => rows('SELECT role,permission FROM role_permissions ORDER BY role,permission')]
  ];
  const result = Object.fromEntries(await Promise.all(options.map(async ([key,perm,fn]) => [key,perm ? await permission(perm,fn) : await fn()])));
  // Issuers need the name and identifier only, independently of member-management permission.
  if (!authorized(user,'members') && authorized(user,'documents')) {
    result.members = await rows("SELECT id,name FROM users WHERE role='advocate' AND enabled=1 ORDER BY name LIMIT 500");
  }
  const activity = result.audit.slice(0,10);
  const stats = {};
  if (authorized(user,'members')) Object.assign(stats,await database.first("SELECT (SELECT COUNT(*) FROM advocates) AS registered_advocates,(SELECT COUNT(*) FROM memberships WHERE status='active') AS active_members"));
  if (authorized(user,'applications')) Object.assign(stats,await database.first(`SELECT COALESCE(SUM(status IN('Submitted','Under review','Correction requested')),0) AS pending_applications,
    COALESCE(SUM(status='Approved'),0) AS approved_applications,COALESCE(SUM(status='Rejected'),0) AS rejected_applications,
    COALESCE(SUM(kind='Membership renewal' AND status IN('Submitted','Under review','Correction requested')),0) AS pending_renewals FROM applications a WHERE 1=1${staffScope}`,...staffArgs));
  if (authorized(user,'grievances')) Object.assign(stats,await database.first(`SELECT COUNT(*) AS grievances,COALESCE(SUM(status IN ('Resolved','Closed')),0) AS resolved_grievances FROM grievances a WHERE 1=1${staffScope}`,...staffArgs));
  if (authorized(user,'payments')) Object.assign(stats,await database.first("SELECT COALESCE(SUM(amount),0) AS payments_collected FROM payments WHERE status='confirmed'"));
  const roles = {};
  for (const row of result.role_rows) (roles[row.role] ||= []).push(row.permission);
  delete result.role_rows;
  return { ...result, stats, activity, roles, payment_enabled:enabled };
}
async function storeMemberFile(database,env,user,data,memberId,type) {
  const submission = type === 'advocate_submission';
  const file = await stageFile(env,data,user,type,memberId);
  expect(file,422,'Choose a file to upload.');
  await withFile(env,file,() => database.batch([
    file.command,
    ...submission ? [touchMember(memberId)] : [],
    audit(user,submission ? 'Advocate file submitted' : 'Member credential uploaded',file.id)
  ]));
  return {id:file.id,message:submission ? 'Your file was submitted to the office.' : 'Private member credential saved.'};
}

function publicationDate(value) {
  if (!value) return null;
  expect(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value),422,'Enter a valid scheduled publication time.');
  dateOnly(value.slice(0,10));
  const parsed = new Date(value + ':00+05:30');
  expect(Number.isFinite(+parsed),422,'Enter a valid scheduled publication time.');
  return parsed.toISOString();
}
async function saveContent(database,env,user,data) {
  requireStaff(user,'content');
  const key = clean(data,'id',80);
  const prior = key ? await database.first('SELECT * FROM content WHERE id=?',key) : null;
  expect(!key || prior,404,'This content record is unavailable.');
  const type = choice(clean(data,'type'),contentTypes);
  const status = choice(clean(data,'status'),['draft','in review','published','scheduled','unpublished','archived']);
  const publishing = authorized(user,'publish');
  expect(publishing || (['draft','in review'].includes(status) && (!prior || ['draft','in review'].includes(prior.status))),403,'Publication and changes to approved content require publisher permission.');
  expect(type !== 'archive' || ['draft','in review','archived'].includes(status),422,'Private archive records cannot be published.');
  const eventDate = dateOnly(clean(data,'event_date',10));
  const scheduled = publicationDate(clean(data,'published_at',16));
  if (status === 'scheduled') expect(scheduled && scheduled > now(),422,'Choose a future date and time for scheduled publication.');
  const entry = {
    id:prior?.id || id(),type,status,title:clean(data,'title',180,true),category:clean(data,'category',100),subtitle:clean(data,'subtitle',160),
    body:clean(data,'body',5000),event_date:eventDate,published_at:status === 'scheduled' ? scheduled : status === 'published' ? now() : prior?.published_at,
    url:httpsUrl(clean(data,'url',1000)),attendance:type === 'meeting' ? clean(data,'attendance',5000) : '',
    version:(prior?.version || 0)+1,created_at:prior?.created_at
  };
  if (type === 'link') expect(entry.url,422,'Enter the approved HTTPS link.');
  const file = await stageFile(env,data,user,'content',entry.id,['officer','gallery'].includes(type),type === 'notice');
  entry.file_id = file?.id || prior?.file_id;
  await withFile(env,file,() => database.batch([
    ...file ? [file.command] : [],contentCommand(entry),contentHistory(entry),audit(user,`Content ${status}`,entry.id)
  ]));
  return {message:'Content saved.'};
}
function memberStatements(data,prior = null) {
  const idValue = prior?.id || id();
  const name = clean(data,'name',120,true);
  const enrollment = clean(data,'enrollment',80) || null;
  const status = choice(clean(data,'status') || 'registered',['registered','active','suspended','inactive']);
  const expiry = dateOnly(clean(data,'expiry',10));
  expect(status === 'registered' || enrollment,422,'Enter an enrollment number for an established membership.');
  const category = clean(data,'category',80) || 'General';
  const publicValue = checked(data,'is_public') && status === 'active' ? 1 : 0;
  const cmd = [
    prior ? ['UPDATE users SET name=?,updated_at=? WHERE id=?',name,now(),idValue]
      : ['INSERT INTO users(id,name,email,password,role,created_at,updated_at,member_updated_at) VALUES(?,?,?,?,?,?,?,?)',idValue,name,emailOf(data),'invitation-pending','advocate',now(),now(),now()],
    ['INSERT INTO advocates(user_id,enrollment,category,is_public,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET enrollment=excluded.enrollment,category=excluded.category,is_public=excluded.is_public,updated_at=excluded.updated_at',idValue,enrollment,category,publicValue,now()]
  ];
  if (status !== 'registered') cmd.push(
    ['INSERT INTO memberships(user_id,number,status,expiry,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET status=excluded.status,expiry=excluded.expiry,updated_at=excluded.updated_at',idValue,reference('MEM'),status,expiry,now(),now()]
  );
  else if (prior) cmd.push(["UPDATE memberships SET status='inactive',updated_at=? WHERE user_id=?",now(),idValue]);
  return {id:idValue,cmd};
}
async function saveMember(database,user,data) {
  requireStaff(user,'members');
  const key = clean(data,'id',80);
  if (!key) requireMemberAdmin(user);
  const prior = key ? await database.first("SELECT id FROM users WHERE id=? AND role='advocate'",key) : null;
  expect(!key || prior,404,'This member record is unavailable.');
  const {id:uid,cmd} = memberStatements(data,prior);
  try { await database.batch([...cmd,audit(user,key ? 'Member record updated' : 'Member record created',uid)]); }
  catch (error) {
    if (/unique constraint/i.test(error.message)) expect(false,409,'A record already uses this email or enrollment number.');
    throw error;
  }
  return {message:'Member record saved.'};
}
async function importRecords(database,user,data,type) {
  if (type === 'notice') requireStaff(user,'content');
  else requireMemberAdmin(user);
  const file = valueOf(data,'file');
  expect(file?.size && file.size <= 150000 && /\.csv$/i.test(file.name),422,'Choose a UTF-8 CSV file of at most 150 KB.');
  const list = parseCsv(await file.text());
  expect(list.length > 0 && list.length <= 40,422,'Provide between 1 and 40 valid data rows per import.');
  const commands = [];
  for (const row of list) {
    if (type === 'notice') {
      const entry = {id:id(),type:'notice',status:'draft',title:clean(row,'title',180,true),category:clean(row,'category',100),
        body:clean(row,'body',5000),event_date:dateOnly(clean(row,'event_date',10))};
      commands.push(contentCommand(entry),contentHistory(entry));
    } else commands.push(...memberStatements({...row,status:row.enrollment ? 'active' : 'registered'}).cmd);
  }
  try { await database.batch([...commands,audit(user,`${type === 'notice' ? 'Notices' : 'Members'} imported`,String(list.length))]); }
  catch (error) {
    if (/unique constraint/i.test(error.message)) expect(false,409,'The file contains an existing or duplicate email or enrollment number. No records were added.');
    throw error;
  }
  return {message:`${list.length} records imported.`};
}
async function saveSettings(database,user,data) {
  requireStaff(user,'settings');
  const values = settingsKeys.map((key) => {
    const value = clean(data,key,1000,key === 'name');
    if (key.endsWith('_url')) return [key,httpsUrl(value)];
    if (key.endsWith('_fee')) expect(value === '' || /^\d{1,7}(?:\.\d{1,2})?$/.test(value),422,'Enter a fee in rupees with up to two decimal places.');
    if (key === 'email' && value) emailOf({email:value});
    if (/^(notification_)/.test(key)) expect(value.length <= 1000,422,'Notification template is too long.');
    if (key === 'registration_fields') expect(value.split(',').every((x) => ['','parent_name','dob','gender','enrollment_date','permanent_address','present_address'].includes(x.trim())),422,'One or more application field names are unsupported.');
    return [key,value];
  });
  await database.batch([...values.map(([key,value]) => settingCommand(key,value)),audit(user,'Website settings updated','Institution')]);
  return {message:'Settings saved.'};
}
async function saveRoles(database,user,data) {
  expect(user?.role === 'superadmin',403,'This function requires the Super Administrator role.');
  const roles = ['president','secretary','staff'];
  await database.batch([
    ["DELETE FROM role_permissions WHERE role IN ('president','secretary','staff')"],
    ...roles.flatMap((role) => allPermissions.filter((key) => checked(data,role + ':' + key)).map((key) => [
      'INSERT INTO role_permissions(role,permission) VALUES(?,?)',role,key])),
    audit(user,'Office permissions modified','Role configuration')
  ]);
  return {message:'Role permissions updated.'};
}
async function saveStaffStatus(database,user,key,data) {
  expect(user?.role === 'superadmin',403,'This function requires the Super Administrator role.');
  const item = await database.first("SELECT id,role FROM users WHERE id=? AND role<>'advocate'",key);
  expect(item && item.id !== user.id && !item.id.startsWith('preview-'),404,'This office account cannot be changed.');
  const enabled = checked(data,'enabled') ? 1 : 0;
  await database.batch([
    ['UPDATE users SET enabled=?,updated_at=? WHERE id=?',enabled,now(),key],
    ...enabled ? [] : [['DELETE FROM sessions WHERE user_id=?',key]],
    audit(user,enabled ? 'Office account reactivated' : 'Office account deactivated',key)
  ]);
  return {message:'Office account updated.'};
}
const reports = {
  members: { query:'SELECT u.name,a.enrollment,m.number,m.status,m.expiry,u.created_at FROM users u JOIN advocates a ON a.user_id=u.id LEFT JOIN memberships m ON m.user_id=u.id WHERE 1=1',date:'u.created_at',headers:['Name','Enrollment','Membership','Status','Expiry','Added'] },
  applications: { query:'SELECT a.reference,a.kind,a.status,a.verification,a.created_at,a.updated_at FROM applications a WHERE 1=1', date:'a.created_at', headers:['Reference','Type','Status','Verification','Submitted','Updated'] },
  renewals: { query:"SELECT a.reference,a.status,m.number,m.expiry,a.created_at FROM applications a LEFT JOIN memberships m ON m.user_id=a.user_id WHERE a.kind='Membership renewal'", date:'a.created_at', headers:['Reference','Status','Membership','Expiry','Submitted'] },
  payments: { query:'SELECT reference,kind,amount,status,created_at FROM payments WHERE 1=1', date:'created_at', headers:['Reference','Purpose','Amount (paise)','Status','Created'] },
  grievances: { query:'SELECT reference,category,status,created_at,updated_at FROM grievances WHERE 1=1', date:'created_at', headers:['Reference','Category','Status','Submitted','Updated'] },
  notices: { query:"SELECT title,category,status,published_at,version,created_at FROM content WHERE type='notice'", date:'created_at', headers:['Title','Category','Status','Published','Version','Created'] },
  activity: { query:'SELECT created_at,action,target FROM audit WHERE 1=1', date:'created_at', headers:['Timestamp','Action','Target'] }
};
async function reportData(database,actor,key,args) {
  requireStaff(actor,'reports');
  expect(Object.hasOwn(reports,key),404,'Report unavailable.');
  const rule = reports[key];
  const from = dateOnly(args.get('from'));
  const to = dateOnly(args.get('to'));
  expect(!from || !to || from <= to,422,'The start date must be on or before the end date.');
  const clauses = [], params = [];
  if (from) { clauses.push(`${rule.date}>=?`); params.push(new Date(from + 'T00:00:00+05:30').toISOString()); }
  if (to) { clauses.push(`${rule.date}<?`); params.push(new Date(new Date(to + 'T00:00:00+05:30').getTime() + 86400000).toISOString()); }
  if (actor.role === 'staff' && ['applications','renewals'].includes(key)) { clauses.push('(a.assignee IS NULL OR a.assignee=?)'); params.push(actor.id); }
  const rows = await database.all(rule.query + clauses.map((x) => ' AND ' + x).join('') + ` ORDER BY ${rule.date} DESC LIMIT 5000`, ...params);
  await database.run(...audit(actor,'Report exported',key));
  if (key === 'activity') {
    const groups = new Map();
    for (const row of rows) {
      const month = new Date(new Date(row.created_at).getTime() + 19800000).toISOString().slice(0,7);
      groups.set(month,(groups.get(month) || 0) + 1);
    }
    const year = new Map();
    for (const [month,count] of groups) year.set(month.slice(0,4),(year.get(month.slice(0,4)) || 0) + count);
    return [['Period','Activity count'],...groups,...Array.from(year,([key,count]) => [key + ' total',count]),[],rule.headers,...rows.map(Object.values)];
  }
  return [rule.headers,...rows.map(Object.values)];
}


async function razor(env,path,body) {
  const result = await fetch('https://api.razorpay.com/v1' + path,{
    method:body ? 'POST' : 'GET',
    headers:{Authorization:'Basic ' + btoa(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET),'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined
  });
  expect(result.ok,502,'The payment gateway could not complete the request. Check your payment status before trying again.');
  return result.json();
}
function stampEvent(eventKey,record,type) {
  return ['INSERT INTO payment_events(event_key,payment_id,event_type,created_at) VALUES(?,?,?,?)',eventKey,record.id,type,now()];
}
async function gatewayWebhook(database,env,ctx,request) {
  expect(providerEnabled(env),404,'Payment endpoint unavailable.');
  const reader = request.body?.getReader();
  expect(reader,400,'Request body missing.');
  const chunks = [];
  let length = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 100000) { await reader.cancel(); expect(false,413,'Webhook body too large.'); }
    chunks.push(value);
  }
  const raw = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { raw.set(chunk,offset); offset += chunk.byteLength; }
  const signature = request.headers.get('x-razorpay-signature') || '';
  const actual = hex(await hmac(enc.encode(env.RAZORPAY_WEBHOOK_SECRET),raw));
  expect(constantEqual(signature,actual),401,'Webhook signature is invalid.');
  const eventKey = request.headers.get('x-razorpay-event-id') || actual;
  if (await database.first('SELECT event_key FROM payment_events WHERE event_key=?',eventKey)) return {ok:true};
  let message;
  try { message = JSON.parse(new TextDecoder().decode(raw)); } catch { expect(false,400,'Invalid webhook payload.'); }
  const link = message.payload?.payment_link?.entity;
  const payment = message.payload?.payment?.entity;
  const refund = message.payload?.refund?.entity;
  const event = message.event;
  if (['refund.processed','refund.failed'].includes(event) && refund?.payment_id) {
    const row = await database.first('SELECT * FROM payments WHERE gateway_payment=? AND refund_id=?',refund.payment_id,refund.id);
    if (!row || row.status !== 'refund pending') return {ok:true};
    const next = event === 'refund.processed' ? 'refunded' : 'confirmed';
    await database.batch([stampEvent(eventKey,row,event),
      ['UPDATE payments SET status=?,refund_id=?,updated_at=? WHERE id=? AND status=?',next,next === 'confirmed' ? null : refund.id,now(),row.id,'refund pending'],
      notification(row.user_id,next === 'refunded' ? 'Refund completed' : 'Refund failed',row.reference),
      audit(null,event,row.reference)]);
    return {ok:true};
  }
  if (!link?.id || !['payment_link.paid','payment_link.cancelled','payment_link.expired'].includes(event)) return {ok:true};
  const row = await database.first('SELECT * FROM payments WHERE gateway_link=? OR (reference=? AND status=?)',link.id,link.reference_id || '', 'creating');
  if (!row || !['creating','pending'].includes(row.status)) return {ok:true};
  const remote = await razor(env,'/payment_links/' + encodeURIComponent(link.id));
  expect(remote.reference_id === row.reference && remote.amount === row.amount && remote.currency === 'INR',422,'Gateway record does not match this fee.');
  if (event === 'payment_link.paid') {
    const remotePayment = payment?.id ? await razor(env,'/payments/' + encodeURIComponent(payment.id)) : null;
    expect(remote.status === 'paid' && remote.amount_paid === row.amount && remotePayment?.status === 'captured' &&
      remotePayment.currency === 'INR' && remotePayment.amount === row.amount,422,'Payment confirmation is incomplete.');
    // Confirm the captured payment belongs to the link rather than another payment with the same amount.
    expect(remote.payments?.some((x) => (x.payment_id || x.id) === remotePayment.id),422,'The captured transaction does not belong to this link.');
    const person = await database.first('SELECT * FROM users WHERE id=?',row.user_id);
    const settings = await getSettings(database);
    const receipt = buildDocument(person,settings,'Payment receipt',`Fee: ${row.kind}\nAmount: INR ${(row.amount/100).toFixed(2)}\nTransaction: ${remotePayment.id}`,row.id);
    const guard = "EXISTS (SELECT 1 FROM payments WHERE id=? AND status IN ('creating','pending'))";
    const text = settings.notification_payment || 'Your payment was verified and a receipt is available.';
    await database.batch([stampEvent(eventKey,row,event),documentCommand(receipt,guard,[row.id]),
      ["UPDATE payments SET status='confirmed',gateway_payment=?,gateway_link=?,receipt_id=?,updated_at=? WHERE id=? AND status IN('creating','pending')",remotePayment.id,link.id,receipt.id,now(),row.id],
      notification(row.user_id,'Payment confirmed',row.reference + ' · ' + text),audit(null,'Payment confirmed',row.reference)]);
    sendNotice(env,ctx,person,'Payment confirmed',row.reference + ' · ' + text);
  } else {
    expect(['cancelled','expired'].includes(remote.status),422,'Payment status does not match the gateway record.');
    await database.batch([stampEvent(eventKey,row,event),
      ["UPDATE payments SET status='failed',updated_at=? WHERE id=? AND status IN('pending','creating')",now(),row.id],
      notification(row.user_id,'Payment link ' + remote.status,row.reference),audit(null,event,row.reference)]);
  }
  return {ok:true};
}
async function requestRefund(database,env,user,key,data) {
  requireStaff(user,'payments');
  expect(providerEnabled(env),503,'Refunds are awaiting gateway configuration.');
  const reason = clean(data,'reason',500,true);
  const row = await database.first("UPDATE payments SET status='refund pending',updated_at=? WHERE id=? AND status='confirmed' AND gateway_payment IS NOT NULL RETURNING *",now(),key);
  expect(row,409,'Only a verified and unrefunded payment can be refunded.');
  const result = await razor(env,'/payments/' + encodeURIComponent(row.gateway_payment) + '/refund',{amount:row.amount,notes:{reference:row.reference,reason}});
  expect(result?.id && result.payment_id === row.gateway_payment && result.amount === row.amount,502,'Refund status is pending reconciliation.');
  await database.batch([['UPDATE payments SET refund_id=?,status=?,updated_at=? WHERE id=?',result.id,result.status === 'processed' ? 'refunded' : 'refund pending',now(),key],
    audit(user,'Refund requested',row.reference),notification(row.user_id,'Refund requested',row.reference)]);
  return {message:'Refund request recorded.'};
}


const secureHeaders = {
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const response = (body,status = 200,headers = {}) => new Response(body,{status,headers:{...secureHeaders,'Cache-Control':'no-store',...headers}});
const json = (data,status = 200,headers = {}) => response(JSON.stringify(data),status,{'Content-Type':'application/json; charset=utf-8',...headers});
function sessionResult({cookie,...data}) { return json(data,200,{'Set-Cookie':cookie}); }
function attachment(data,name,type,download = true) {
  return response(data,200,{'Content-Type':type,'Content-Disposition':`${download ? 'attachment' : 'inline'}; filename="${name.replace(/[^a-z0-9 ._-]/gi,'_')}"`});
}
const pdf = (data,name) => attachment(data,name,'application/pdf');
const validKey = (value) => /^[a-z0-9-]{1,81}$/i.test(value || '');

async function downloadFile(database,user,env,key) {
  const file = await database.first('SELECT * FROM files WHERE id=?',key);
  expect(file,404,'This attachment is unavailable.');
  let permission = false;
  if (file.parent_type === 'content') {
    const content = await database.first('SELECT type,file_id FROM content WHERE id=?',file.parent_id);
    const publicItem = content && content.type !== 'archive' && await publicEntry(database,content.type,file.parent_id);
    const publicAttachment = publicItem?.file_id === file.id && (publicItem.status !== 'archived' || publicItem.type === 'notice');
    permission = user?.role === 'advocate' ? Boolean(publicAttachment && publicItem.type === 'notice') : Boolean(authorized(user,'content') || publicAttachment);
  } else if (file.parent_type === 'advocate_submission') {
    permission = user?.id === file.owner_id || authorized(user,'applications');
  } else if (file.parent_type === 'member_credential') {
    permission = Boolean(authorized(user,'documents'));
  } else if (['application','grievance'].includes(file.parent_type)) {
    const table = file.parent_type === 'application' ? 'applications' : 'grievances';
    const parent = await database.first(`SELECT user_id,assignee FROM ${table} WHERE id=?`,file.parent_id);
    permission = Boolean(user?.role !== 'advocate' && parent && canReadRecord(user,table,parent));
  }
  expect(permission,404,'This attachment is unavailable.');
  const stored = await env.BUCKET?.get(key);
  expect(stored,404,'This attachment is unavailable.');
  const sensitive = file.parent_type !== 'content' || file.mime === 'application/pdf';
  let bytes = await stored.arrayBuffer();
  if (stored.customMetadata?.iv) bytes = await decrypt(bytes,bytesFromHex(stored.customMetadata.iv),env,key);
  if (user && sensitive) await database.run(...audit(user,'Attachment downloaded',key));
  return attachment(bytes,file.name,file.mime,sensitive);
}

async function getAction(database,request,env,url,user,parts) {
  const [scope,a,b,c] = parts;
  const preview = isPreview(env);
  if (scope === 'public' && !a) {
    const [settings,entries] = await Promise.all([getSettings(database),publicEntries(database)]);
    return {preview,settings:Object.fromEntries(settingsKeys.map((key) => [key,settings[key] || ''])),
      entries:user?.role === 'advocate' ? entries.filter((entry) => entry.type === 'notice') : entries};
  }
  if (scope === 'chat' && !a) return memberChat(database,user,null,url.searchParams);
  if (scope === 'member-payment' && !a) return memberPaymentLink(database,user);
  if (scope === 'admin' && a === 'accounts' && !b) return memberIndex(database,user,url.searchParams);
  if (scope === 'admin' && a === 'chat') return b ? memberChat(database,user,b,url.searchParams) : memberIndex(database,user,url.searchParams,true);
  if (scope === 'admin' && a === 'payment-link' && !b) return memberPaymentLink(database,user,null,true);
  if (user?.role === 'advocate') {
    const readsAllowed = ['session','dashboard','files'].includes(scope) || (scope === 'public' && a === 'notice');
    expect(readsAllowed,403,'This account can read notices and manage its own file submissions.');
  }
  if (scope === 'public' && ['notice','download'].includes(a) && b?.endsWith('.pdf')) {
    const item = await publicEntry(database,a,b.slice(0,-4));
    expect(item && (item.status !== 'archived' || a === 'notice'),404,'This document is unavailable.');
    const settings = await getSettings(database);
    const lines = [item.category || '', item.event_date || item.published_at?.slice(0,10), '', item.body || ''];
    if (a === 'download' && preview) {
      const rows = item.category === 'Renewal' ? ['Membership number','Full name','Enrollment number','Renewal period','Mobile or email']
        : item.category === 'Membership' ? ['Full name','Bar Council enrollment number','State Bar Council','Court affiliation','Mobile or email'] : ['Full name','Membership or application reference','Service requested','Contact'];
      lines.push('',...rows.map((name) => name + ': ____________________________'),'', 'Notes: ____________________________________________________', 'Applicant signature: __________________    Date: ______________');
    }
    if (a === 'download' && !preview) expect(item.file_id,404,'The office has not attached an approved form.');
    if (a === 'download' && item.file_id) return downloadFile(database,user,env,item.file_id);
    return pdf(makePdf(settings.name,item.title,lines,{preview}),b);
  }
  if (scope === 'session' && !a) return {user};
  if (scope === 'directory') return directoryOf(database,a,url.searchParams.get('q') || '',url.searchParams.get('category') || '');
  if (scope === 'dashboard' && !a) {
    requireAdvocate(user);
    const files = await database.all(
      "SELECT id,name,size,created_at FROM files WHERE parent_type='advocate_submission' AND parent_id=? AND owner_id=? ORDER BY created_at DESC,id DESC LIMIT 500",user.id,user.id);
    return {files};
  }
  if (scope === 'admin' && !a) return officeDashboard(database,user,providerEnabled(env));
  if (scope === 'admin' && a === 'content' && c === 'history') {
    requireStaff(user,'content');
    return {rows:await database.all('SELECT version,title,status,created_at FROM content_history WHERE content_id=? ORDER BY version DESC',b)};
  }
  if (scope === 'admin' && a === 'reports' && b?.includes('.')) {
    const [kind,format] = b.split('.');
    expect(['pdf','csv','xlsx'].includes(format),404,'Unsupported report format.');
    const rows = await reportData(database,user,kind,url.searchParams);
    if (format === 'xlsx') return attachment(xlsx(rows),b,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (format === 'csv') return attachment(csv(rows),b,'text/csv; charset=utf-8');
    const settings = await getSettings(database);
    return pdf(makePdf(settings.name,`Report: ${kind}`,rows.map((row) => row.join('  |  ')),{preview}),b);
  }
  if (scope === 'files' && validKey(a)) return downloadFile(database,user,env,a);
  if (['applications','grievances'].includes(scope) && validKey(a)) {
    requireStaff(user,scope);
    const item = await recordOf(database,user,env,scope === 'applications' ? 'application' : 'grievance',a);
    if (scope === 'applications' && b === 'acknowledgement.pdf') {
      const settings = await getSettings(database);
      return pdf(makePdf(settings.name,'Application acknowledgement',[
        `Reference: ${item.reference}`,`Applicant: ${item.name}`,`Service: ${item.kind}`,`Submitted: ${item.created_at.slice(0,10)}`,
        `Status: ${item.status}`,'', 'Keep this reference to check your application status.','Portal-generated acknowledgement.'
      ],{preview}),item.reference + '.pdf');
    }
    return item;
  }
  if (scope === 'certificates' && a?.endsWith('.pdf')) {
    requireUser(user);
    const item = await database.first('SELECT * FROM documents WHERE id=?',a.slice(0,-4));
    expect(item && (item.user_id === user.id || authorized(user,'documents') || (item.kind === 'Payment receipt' && authorized(user,'payments'))),404,'This document is unavailable.');
    const qrUrl = (env.PORTAL_ORIGIN || new URL(request.url).origin) + '/#/verify?reference=' + item.token;
    await database.run(...audit(user,'Issued document downloaded',item.number));
    return pdf(makePdf(item.issuer,item.kind,[
      `Document number: ${item.number}`,`Holder: ${item.holder}`,`Issued: ${item.created_at.slice(0,10)}  |  Status: ${item.status.toUpperCase()}`,
      '',item.note,'',item.signatory ? 'Authorized signatory: ' + item.signatory : '',item.footer || '',
      'Portal-generated record. No digital signature is applied.','',`Verification code: ${item.token}`,qrUrl
    ],{url:qrUrl,preview}),item.number + '.pdf');
  }
  throw new Problem(404,'This endpoint is unavailable.');
}

async function postAction(database,request,env,ctx,user,parts,data) {
  const [scope,a,b,c] = parts;
  if (scope === 'auth') {
    if (a === 'password') return changeMemberPassword(database,request,env,user,data);
    if (a === 'login') return sessionResult(await signIn(database,request,env,data));
    if (a === 'logout') return sessionResult(await signOut(database,request,user));
    if (a === 'recovery') return recovery(database,request,env,data);
    if (a === 'reset') return reset(database,request,env,data);
    if (a === 'bootstrap') {
      const secret = request.headers.get('x-bootstrap-token') || '';
      expect(env.PORTAL_BOOTSTRAP_TOKEN?.length >= 32 && constantEqual(secret,env.PORTAL_BOOTSTRAP_TOKEN),404,'This endpoint is unavailable.');
      return staffAccount(database,env,user,data,true);
    }
  }
  if (scope === 'chat' && !a) {
    requireAdvocate(user);
    await rate(database,request,'member-chat',30,user.id,60);
    return memberChat(database,user,null,null,data);
  }
  if (scope === 'uploads' && !a) {
    requireAdvocate(user);
    await rate(database,request,'advocate-upload',20,user.id);
    return storeMemberFile(database,env,user,data,user.id,'advocate_submission');
  }
  if (user?.role === 'advocate') expect(false,403,'This account can read notices and manage its own file submissions.');
  if (scope === 'track') {
    await rate(database,request,'track',25);
    const email = emailOf(data);
    const record = await database.first('SELECT a.reference,a.kind,a.status,a.updated_at AS date FROM applications a JOIN users u ON u.id=a.user_id WHERE a.reference=? AND u.email=?',clean(data,'reference',100,true),email);
    expect(record,404,'No application matches that reference and email.');
    return {...record,preview:isPreview(env)};
  }
  if (scope === 'verify') {
    await rate(database,request,'verify-document',30);
    const code = clean(data,'reference',100,true);
    const doc = await database.first('SELECT number,kind,status,created_at AS date FROM documents WHERE token=? OR number=?',code,code);
    expect(doc,404,'No document matches that code.');
    return {...doc,preview:isPreview(env)};
  }
  if (scope === 'enquiries') {
    await rate(database,request,'contact-enquiry',12);
    const key = id();
    await database.batch([['INSERT INTO enquiries(id,name,email,subject,message,created_at) VALUES(?,?,?,?,?,?)',key,clean(data,'name',120,true),
      emailOf(data),clean(data,'subject',180,true),clean(data,'message',5000,true),now()],audit(user,'Office enquiry received',key)]);
    return {message:'Enquiry received.'};
  }
  if (scope === 'admin') {
    requireStaff(user);
    if (a === 'accounts' && !b) return createMemberAccount(database,env,user,data);
    if (a === 'accounts' && b && c === 'password') return adminMemberPassword(database,env,user,b,data);
    if (a === 'accounts' && b && c === 'status') return setMemberStatus(database,user,b,data);
    if (a === 'chat' && b && !c) return memberChat(database,user,b,null,data);
    if (a === 'payment-link' && !b) return memberPaymentLink(database,user,data,true);
    if (a === 'applications' && c === 'review') return reviewApplication(database,env,ctx,user,b,data);
    if (a === 'grievances' && c === 'review') return updateGrievanceRecord(database,env,ctx,user,b,data,true);
    if (a === 'appointments' && c === 'review') return appointment(database,user,data,b);
    if (a === 'documents') {
      if (b === 'credentials' && !c) {
        requireStaff(user,'documents');
        const memberId = clean(data,'user_id',80,true);
        expect(await database.first("SELECT id FROM users WHERE id=? AND role='advocate'",memberId),422,'Select a registered advocate.');
        await rate(database,request,'office-credential-upload',100,user.id);
        return storeMemberFile(database,env,user,data,memberId,'member_credential');
      }
      if (!b) return issueDocument(database,env,user,data);
      if (c === 'revoke') return revokeDocument(database,user,b,data);
    }
    if (a === 'content') return b === 'import' ? importRecords(database,user,data,'notice') : saveContent(database,env,user,data);
    if (a === 'members') return b === 'import' ? importRecords(database,user,data,'member') : saveMember(database,user,data);
    if (a === 'settings') return saveSettings(database,user,data);
    if (a === 'roles') return saveRoles(database,user,data);
    if (a === 'payments' && c === 'refund') return requestRefund(database,env,user,b,data);
    if (a === 'staff') {
      expect(user.role === 'superadmin',403,'This function requires the Super Administrator role.');
      return c === 'status' ? saveStaffStatus(database,user,b,data) : staffAccount(database,env,user,data);
    }
  }
  throw new Problem(404,'This endpoint is unavailable.');
}
function createSite(assets) {
  return {
    async fetch(request,env = {},ctx) {
      const url = new URL(request.url);
      const method = request.method.toUpperCase();
      if (!url.pathname.startsWith('/api/')) {
        const asset = assets.get(url.pathname) || (url.pathname === '/' ? assets.get('/') : null);
        if (!asset || !['GET','HEAD'].includes(method)) return response('Page unavailable',404,{'Content-Type':'text/plain; charset=utf-8'});
        return response(method === 'HEAD' ? null : asset.body,200,{'Content-Type':asset.type,'Cache-Control':url.pathname === '/' ? 'no-cache' : 'public, max-age=300'});
      }
      try {
        expect(productionReady(env),503,'The office must configure the production encryption key.');
        const database = db(env);
        await provision(database,env);
        if (!isPreview(env)) {
          const marker = await database.first("SELECT value FROM settings WHERE key='_initialized'");
          expect(marker?.value === 'production',503,'Production requires a new database without preview records.');
        }
        const parts = url.pathname.slice(5).split('/').filter(Boolean).map(decodeURIComponent);
        if (method === 'POST' && parts.join('/') === 'payments/gateway/webhook') return json(await gatewayWebhook(database,env,ctx,request));
        if (method === 'POST') {
          const origin = request.headers.get('origin');
          const expected = env.PORTAL_ORIGIN || url.origin;
          const bootstrap = parts.join('/') === 'auth/bootstrap';
          expect((bootstrap && !origin) || (origin && origin === expected && request.headers.get('sec-fetch-site') !== 'cross-site'),403,'This request must be submitted from the portal.');
        }
        const user = await getUser(database,request);
        let result;
        if (method === 'GET') result = await getAction(database,request,env,url,user,parts);
        else if (method === 'POST') {
          const type = request.headers.get('content-type') || '';
          const canUpload = ['uploads','admin'].includes(parts[0]) && type.startsWith('multipart/form-data');
          const data = await dataOf(request,canUpload ? FormLimit : 24000);
          result = await postAction(database,request,env,ctx,user,parts,data);
        } else throw new Problem(405,'This request method is unavailable.');
        return result instanceof Response ? result : json(result);
      } catch (error) {
        if (error instanceof Problem) return json({error:error.message},error.status);
        if (/unique constraint/i.test(error.message || '')) return json({error:'This record already exists or changed during the request. Refresh and try again.'},409);
        console.error('Portal operation failed',request.method,url.pathname,error?.message);
        return json({error:'The service could not complete your request. Please try again later.'},500);
      }
    }
  };
}

export default createSite(new Map([["/", {type:"text/html; charset=utf-8", body:"<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <meta name=\"description\" content=\"Find notices, forms, and membership services for the District Court Bar Association demonstration portal.\">\n  <meta name=\"theme-color\" content=\"#0c1a2e\">\n  <title>District Court Bar Association | Member Services</title>\n  <link rel=\"stylesheet\" href=\"/assets/style.css\">\n  <script src=\"/assets/app.js?v=2\" type=\"module\"></script>\n</head>\n<body>\n  <a class=\"skip\" href=\"#main\">Skip to main content</a>\n  <div id=\"masthead\"></div>\n  <main id=\"main\" tabindex=\"-1\">\n    <div class=\"wrap loading\" role=\"status\">Loading Bar Association Portal…</div>\n  </main>\n  <footer id=\"footer\"></footer>\n  <dialog id=\"dialog\"><div id=\"dialog-body\"></div></dialog>\n  <div id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n</body>\n</html>\n"}],
["/assets/style.css", {type:"text/css; charset=utf-8", body:":root {\n  color-scheme: light;\n  --navy: #0d1c31;\n  --deep: #081628;\n  --slate: #42536a;\n  --gold: #ba914d;\n  --light-gold: #e2bb77;\n  --muted: #596779;\n  --line: #dce1e7;\n  --paper: #f5f7fa;\n  --white: #fff;\n  --serif: Georgia, 'Times New Roman', serif;\n  --sans: 'Inter', 'Segoe UI', sans-serif;\n  font-family: var(--sans);\n  background: var(--white);\n  color: var(--navy);\n}\n* { box-sizing: border-box; }\nbody { margin: 0; font-size: 1rem; line-height: 1.55; }\nbutton, input, select, textarea { font: inherit; }\nbutton, summary { cursor: pointer; }\nbutton, a, input, select, textarea { -webkit-tap-highlight-color: transparent; }\n:focus-visible { outline: 3px solid #987337; outline-offset: 4px; }\na { color: inherit; text-decoration: none; }\nimg { display: block; max-width: 100%; }\nh1,h2,h3,p { margin-top: 0; }\nh1,h2,h3 { line-height: 1.12; }\nh1,h2 { font-family: var(--serif); font-weight: 400; letter-spacing: -.035em; }\nh2 { font-size: clamp(2rem, 4.2vw, 2.65rem); margin-bottom: .6rem; }\nh3 { font-size: 1.12rem; }\np { margin-bottom: 1rem; }\n.wrap { width: min(1220px, calc(100% - 104px)); margin-inline: auto; }\n.icon { width: 1.24em; height: 1.24em; flex: 0 0 auto; vertical-align: -.24em; }\n.skip { position: fixed; z-index: 20; background: white; padding: .8rem; left: 1rem; top: -5rem; }\n.skip:focus { top: 1rem; }\n.topbar { background: var(--deep); color: #d9e0ea; font-size: .81rem; }\n.topbar .wrap, .brandbar .wrap, .navbar .wrap { display: flex; align-items: center; }\n.topbar .wrap { min-height: 38px; justify-content: space-between; gap: .75rem; }\n.topbar a:hover, .topbar button:hover { color: var(--light-gold); }\n.topbar-left, .topbar-right { display: flex; align-items: center; gap: 1.4rem; }\n.topbar-right { gap: .9rem; }\n.topbar-left span { display: flex; align-items: center; gap: .46rem; }\n.topbar .icon { color: #d2ab69; }\n.topbar button { border: 0; background: transparent; color: inherit; padding: .08rem; font-size: .83rem; }\n.preview-state { color: #f1ca84; border-left: 1px solid #4d5360; padding-left: 1.1rem; }\n.brandbar { background: white; border-bottom: 1px solid #e9edf1; }\n.brandbar .wrap { justify-content: space-between; gap: 1rem; min-height: 102px; }\n.brand, .brand-copy, .head-actions { display: flex; align-items: center; gap: .9rem; }\n.brand-copy { display: block; }\n.brand-title { display: block; font: 400 clamp(1.3rem, 2.5vw, 2rem)/1.1 var(--serif); letter-spacing: -.025em; }\n.brand-sub { display: block; color: var(--muted); font-size: .84rem; margin-top: .28rem; }\n.brand-mark { width: 58px; aspect-ratio: 1; display: grid; place-items: center; background: var(--navy); color: var(--light-gold); border: 1px solid #b99155; border-radius: 50%; box-shadow: inset 0 0 0 4px var(--navy), inset 0 0 0 5px #b99155; flex: none; }\n.brand-mark .icon { width: 30px; height: 30px; }\n.brand-mark img { border-radius: 50%; width: 100%; aspect-ratio: 1; object-fit: contain; background: white; }\n.button, .icon-button { display: inline-flex; align-items: center; justify-content: center; gap: .55rem; min-height: 44px; padding: .62rem 1rem; border: 1px solid transparent; border-radius: 5px; font-size: .94rem; font-weight: 650; line-height: 1.25; transition: background .15s, border-color .15s, box-shadow .15s; text-align: center; }\n.button.primary { background: var(--navy); color: white; border-color: var(--navy); }\n.button.primary:hover { background: #203959; }\n.button.gold { background: var(--light-gold); color: #162133; border-color: var(--light-gold); }\n.button.gold:hover { background: #f1ce93; border-color: #f1ce93; }\n.button.outline { background: transparent; border-color: #aeb9c6; color: inherit; }\n.button.outline:hover, .icon-button:hover { background: #e7edf5; }\n.button.light-outline { background: #12223fa0; border-color: #bac5d5a0; color: white; }\n.button.light-outline:hover { background: #31445c; }\n.button.danger { background: #fbe9e7; color: #8b2d2b; }\n.button.small { min-height: 36px; font-size: .86rem; padding: .42rem .68rem; }\n.icon-button { width: 44px; padding: 0; background: transparent; border-color: var(--line); color: var(--navy); }\n.navbar { border-bottom: 1px solid #dfe4ea; background: var(--white); position: relative; z-index: 3; }\n.navbar .wrap { min-height: 52px; gap: clamp(1.12rem, 3vw, 2.35rem); }\n.navbar a { display: flex; align-items: center; min-height: 51px; font-size: .91rem; font-weight: 580; border-bottom: 3px solid transparent; padding-top: 3px; white-space: nowrap; }\n.navbar a:hover, .navbar a[aria-current=page] { border-color: var(--gold); color: #79571e; }\n.mobile-toggle { display: none; }\n.hero { color: white; min-height: 438px; display: grid; align-items: center; position: relative; isolation: isolate; background: #152742; --hero-overlay: linear-gradient(90deg,#101f35 4%,#101f35 31%,#101f35e8 43%,#101f3594 61%,#101f3530 86%); }\n.hero-photo, .hero::after { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }\n.hero-photo { z-index: -2; }\n.hero::after { content: \"\"; background: var(--hero-overlay); z-index: -1; }\n.hero .wrap { padding-block: 54px 61px; }\n.hero-copy { max-width: 610px; }\n.eyebrow { display: flex; align-items: center; gap: .6rem; color: #886327; font-weight: 750; letter-spacing: .12em; text-transform: uppercase; font-size: .76rem; margin-bottom: .7rem; }\n.eyebrow::before { content: ''; width: 1.6rem; height: 1px; background: currentColor; }\n.hero .eyebrow { color: #eac482; margin-bottom: 1rem; }\n.hero h1 { font-size: clamp(3rem, 5.2vw, 5rem); line-height: 1.01; margin: 0 0 1.18rem; max-width: 640px; }\n.hero .description { max-width: 493px; color: #e0e7ef; margin-bottom: 1.6rem; font-size: 1.07rem; line-height: 1.62; }\n.actions { display: flex; gap: .7rem; align-items: center; flex-wrap: wrap; }\n.announcement { background: #f9f4e9; border-bottom: 1px solid #e9ddc5; }\n.announcement .wrap { min-height: 60px; display: flex; align-items: center; gap: 1.15rem; padding-block: .65rem; }\n.announce-label { display: inline-flex; align-items: center; gap: .48rem; color: #7e561e; font-weight: 750; font-size: .88rem; white-space: nowrap; }\n.announce-item { padding-left: 1rem; border-left: 1px solid #dbc9a6; font-size: .91rem; }\n.text-link { display: inline-flex; align-items: center; gap: .4rem; color: #70501e; font-weight: 700; font-size: .9rem; background: none; border: 0; padding: 0; }\n.text-link:hover { text-decoration: underline; text-underline-offset: 3px; }\n.announcement .text-link { margin-left: auto; white-space: nowrap; }\n.section { padding-block: 55px; }\n.section.tint { background: var(--paper); border-block: 1px solid #e8edf1; }\n.home-grid { display: grid; grid-template-columns: 1.06fr 1fr; gap: 38px; align-items: start; }\n.section-top { display: flex; justify-content: space-between; align-items: end; gap: .7rem 1.2rem; flex-wrap: wrap; margin-bottom: 1.15rem; }\n.section-top h2, .section-top p { margin-bottom: 0; }\n.section-top p { color: var(--muted); margin-top: .43rem; }\n.notice-board { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: white; }\n.notice-row { display: grid; grid-template-columns: 55px 1fr 23px; gap: .85rem; align-items: center; padding: .83rem .95rem; min-height: 82px; }\n.notice-row + .notice-row { border-top: 1px solid #e7ebf0; }\n.notice-row:hover { background: #f4f6fa; }\n.date-tile { display: grid; place-content: center; text-align: center; width: 53px; min-height: 54px; background: #f2f4f7; border: 1px solid #e6eaf0; border-radius: 5px; color: var(--navy); }\n.date-tile span:first-child { font: 400 1.35rem/.99 var(--serif); }\n.date-tile span:last-child { font-size: .69rem; text-transform: uppercase; font-weight: 750; letter-spacing: .06em; margin-top: .22rem; color: #485972; }\n.notice-copy { min-width: 0; }\n.notice-copy strong { display: block; font-size: .95rem; line-height: 1.38; }\n.notice-copy span { display: block; color: #7f5e30; font-size: .76rem; margin-top: .3rem; font-weight: 700; }\n.notice-row > .icon { color: #8b6632; }\n.services-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 11px; }\n.service-card { min-width: 0; min-height: 116px; display: flex; align-items: flex-start; gap: .78rem; padding: 1rem .84rem; border-radius: 7px; border: 1px solid var(--line); background: white; transition: box-shadow .15s, border-color .15s; }\n.service-card:hover { border-color: #bc9761; box-shadow: 0 3px 13px #172a4411; }\n.service-icon { width: 37px; height: 37px; display: grid; place-items: center; color: #8c652a; background: #f8f1e4; border-radius: 5px; flex: none; }\n.service-card strong { display: block; font-size: .93rem; line-height: 1.27; margin: .1rem 0 .29rem; }\n.service-card p { color: var(--muted); font-size: .83rem; line-height: 1.43; margin: 0; }\n.cards { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 1rem; }\n.card { background: white; border: 1px solid var(--line); border-radius: 8px; padding: 1.15rem; min-width: 0; }\n.card h3 { margin: .3rem 0 .55rem; }\n.card p:last-child { margin-bottom: 0; }\n.card .service-icon { margin-bottom: .7rem; }\n.muted { color: var(--muted); }\n.meta { color: var(--muted); font-size: .86rem; }\n.event-time { margin-top: .75rem; }\n.page-top { background: #142740; color: white; padding: 31px 0 41px; }\n.page-top h1 { margin: 0; font-size: clamp(2.6rem, 6vw, 4.35rem); }\n.page-top p { color: #d8e0eb; margin: .65rem 0 0; max-width: 730px; }\n.breadcrumb { display: flex; gap: .55rem; align-items: center; color: #d7e1ee; margin-bottom: .9rem; font-size: .85rem; }\n.breadcrumb a:hover { text-decoration: underline; }\n.content { padding-block: 42px 68px; min-height: 43vh; }\n.content-narrow { max-width: 850px; }\n.article-body { white-space: pre-wrap; overflow-wrap: anywhere; color: #34445a; }\n.stack { display: grid; gap: .8rem; }\n.filter-bar { display: flex; gap: .7rem; align-items: end; margin-bottom: 1.15rem; flex-wrap: wrap; }\n.filter-bar > label:first-child { flex: 2 1 250px; }\n.filter-bar > label { flex: 1 1 135px; }\nlabel { display: grid; gap: .32rem; font-weight: 650; color: #23364f; font-size: .9rem; }\ninput, select, textarea { width: 100%; padding: .62rem .74rem; border: 1px solid #aeb9c6; border-radius: 5px; background: white; color: var(--navy); min-height: 43px; }\ninput[type=checkbox] { width: 1em; min-height: 0; height: 1em; margin: 0; accent-color: var(--navy); }\n.check { display: flex; gap: .55rem; align-items: baseline; }\ntextarea { resize: vertical; min-height: 106px; }\nform.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }\n.full { grid-column: 1/-1; }\n.form-box { max-width: 790px; }\nfieldset { border: 1px solid var(--line); border-radius: 6px; padding: .9rem; }\nlegend { font-weight: 700; padding: 0 .35rem; }\n.empty, .callout { padding: 1rem 1.1rem; border: 1px solid var(--line); border-radius: 7px; background: #f4f6fa; color: #374a62; }\n.callout.warm { border-color: #e5d0a6; background: #fbf5e8; color: #6f5124; }\n.callout.good { border-color: #b7d9c5; background: #eef8f2; color: #21573b; }\n.error { color: #8b2220; font-weight: 600; white-space: pre-wrap; }\n.error:empty { display: none; }\ndetails.faq { border: 1px solid var(--line); border-radius: 6px; padding: .9rem 1rem; }\ndetails.faq summary { font-weight: 700; }\ndetails.faq p { margin: .65rem 0 0; }\n.split { display: grid; grid-template-columns: 1.1fr .9fr; gap: 1.2rem; align-items: start; }\n.grid-two { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 1rem; }\n.portal-head { display: flex; justify-content: space-between; gap: 1rem; align-items: center; margin-bottom: 1rem; flex-wrap: wrap; }\n.portal-head h2 { margin: 0; }\n.portal-layout { display: grid; grid-template-columns: 222px minmax(0,1fr); gap: 1.6rem; align-items: start; }\n.portal-nav { display: grid; gap: .25rem; border: 1px solid var(--line); border-radius: 7px; padding: .55rem; background: #f6f8fb; }\n.portal-nav a { display: flex; gap: .6rem; align-items: center; border-radius: 5px; padding: .55rem .64rem; font-size: .91rem; }\n.portal-nav a:hover, .portal-nav [aria-current=page] { background: #dfebf8; font-weight: 650; }\n.portal-nav .icon { color: #566d89; }\n.table-frame { width: 100%; overflow-x: auto; border: 1px solid var(--line); border-radius: 7px; }\ntable { width: 100%; border-collapse: collapse; text-align: left; font-size: .9rem; white-space: normal; }\nth, td { padding: .72rem .8rem; border-bottom: 1px solid var(--line); vertical-align: middle; }\nth { background: #f0f4f8; font-weight: 720; }\ntr:last-child td { border-bottom: 0; }\ntd { overflow-wrap: anywhere; }\n.status { display: inline-block; border-radius: 4px; background: #eaf0f8; color: #30496a; padding: .15rem .45rem; font-size: .77rem; font-weight: 700; white-space: nowrap; }\n.status.approved,.status.resolved,.status.confirmed,.status.published,.status.active { background: #e1f3e9; color: #1c6645; }\n.status.rejected,.status.revoked,.status.failed,.status.suspended { background: #fae9e8; color: #8f3029; }\n.status.submitted,.status.awaiting-information,.status.correction-requested { background: #f8efdb; color: #745121; }\n.stats { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: .7rem; margin-bottom: 1.2rem; }\n.stat { border: 1px solid var(--line); border-radius: 7px; background: #f7f9fb; padding: .75rem; }\n.stat strong { display: block; font: 400 1.85rem var(--serif); }\n.stat span { color: var(--muted); font-size: .8rem; }\n.workflow { border-left: 2px solid #c6a265; padding: .15rem .85rem; margin-left: .25rem; }\n.site-footer { background: var(--deep); color: #e1e7f1; padding: 38px 0 0; }\n.foot-grid { display: grid; grid-template-columns: 1.7fr 1fr 1fr 1fr; gap: 1.5rem; }\n.foot-brand .brand-title { font-size: 1.35rem; }\n.foot-brand .brand-mark { width: 48px; }\n.foot-brand .brand-mark .icon { width: 24px; height: 24px; }\n.site-footer h3 { color: #e9c384; margin: 0 0 .72rem; font-size: .91rem; }\n.site-footer p, .site-footer a { font-size: .89rem; }\n.site-footer p { max-width: 310px; color: #bbc7d7; margin-top: .7rem; }\n.foot-links { display: grid; gap: .38rem; justify-items: start; }\n.foot-links a:hover { text-decoration: underline; }\n.foot-bottom { margin-top: 1.4rem; border-top: 1px solid #36435a; display: flex; justify-content: space-between; padding-block: .85rem; gap: .5rem 1rem; flex-wrap: wrap; color: #b9c5d5; font-size: .8rem; }\n#toast { position: fixed; z-index: 8; bottom: 1.2rem; right: 1.2rem; max-width: min(28rem, calc(100% - 2.4rem)); }\n#toast:not(:empty) { background: var(--navy); border: 1px solid #8fa1b8; color: white; border-radius: 6px; padding: .78rem 1.1rem; }\ndialog { width: min(690px, calc(100% - 2rem)); max-height: 88vh; padding: 1.35rem; border: 1px solid var(--line); border-radius: 10px; color: var(--navy); }\ndialog::backdrop { background: #09182ebc; }\n.dialog-head { display: flex; gap: .9rem; align-items: start; justify-content: space-between; margin-bottom: .85rem; }\n.dialog-head h2 { margin: 0; }\n.loading { padding-block: 4rem; min-height: 16rem; }\n.verified { font-family: ui-monospace, monospace; letter-spacing: .025em; overflow-wrap: anywhere; }\n@media (max-width: 1100px) { .wrap { width: calc(100% - 72px); } .home-grid { gap: 25px; } .service-card { padding: .9rem .69rem; gap: .55rem; } }\n@media (max-width: 880px) {\n  .wrap { width: calc(100% - 48px); }\n  .home-grid { grid-template-columns: 1fr; gap: 36px; }\n  .navbar .wrap { gap: .96rem; }\n  .navbar a { font-size: .83rem; }\n  .foot-grid { grid-template-columns: 1.3fr 1fr; }\n  .stats { grid-template-columns: repeat(2,minmax(0,1fr)); }\n  .cards { grid-template-columns: repeat(2,minmax(0,1fr)); }\n}\n@media (max-width: 650px) {\n  .wrap { width: calc(100% - 32px); }\n  .topbar-left, .topbar-right { gap: .47rem; }\n  .topbar-left > span:first-child, .topbar-right a { display: none; }\n  .preview-state { border: 0; padding-left: 0; }\n  .brandbar .wrap { min-height: 75px; gap: .45rem; }\n  .brand { gap: .55rem; }\n  .brand-mark { width: 43px; }\n  .brand-mark .icon { width: 23px; height: 23px; }\n  .brand-title { font-size: clamp(1.05rem, 5.3vw, 1.55rem); }\n  .brand-sub { font-size: .72rem; }\n  .head-actions { gap: .35rem; }\n  .head-actions > a { display: none; }\n  .head-actions .icon-button { width: 36px; min-height: 36px; }\n  .mobile-toggle { display: inline-flex; }\n  .navbar .wrap { display: none; padding-block: .3rem; }\n  .navbar.open .wrap { display: grid; grid-template-columns: 1fr 1fr; gap: .2rem .7rem; }\n  .navbar a { min-height: 41px; }\n  .hero { min-height: 421px; --hero-overlay: linear-gradient(90deg,#101f35f5 1%,#101f35da 45%,#101f3575 100%); }\n  .hero .wrap { padding-block: 37px; }\n  .hero h1 { font-size: clamp(2.75rem, 10vw, 4rem); }\n  .hero .description { font-size: 1rem; }\n  .announcement .wrap { align-items: start; gap: .3rem .55rem; flex-wrap: wrap; }\n  .announce-item { border: 0; padding-left: 0; flex-basis: 100%; order: 3; }\n  .section { padding-block: 33px; }\n  .content { padding-block: 29px 48px; }\n  .split,.portal-layout { grid-template-columns: 1fr; }\n  .portal-nav { grid-template-columns: repeat(2,minmax(0,1fr)); }\n  .cards { grid-template-columns: 1fr; }\n  .services-grid { gap: .55rem; }\n  .service-card { flex-direction: column; padding: .73rem; }\n  form.form-grid { grid-template-columns: 1fr; }\n  .notice-row { gap: .55rem; padding: .65rem; }\n}\n@media (max-width: 360px) { .head-actions > button:first-child { display: none; } .foot-grid,.grid-two { grid-template-columns: 1fr; } }\n@media print {\n  #masthead,#footer,#toast,.button,.icon-button,.portal-nav,.breadcrumb { display: none !important; }\n  .wrap,.content { width: 100%; padding: 0; }\n  .page-top { color: black; background: white; }\n  .page-top p { color: black; }\n  dialog[open] { position: static; width: 100%; border: 0; max-height: none; }\n  body:has(dialog[open]) #main { display: none; }\n}\n@media (prefers-reduced-motion: reduce) { *,*::before,*::after { transition-duration: .001ms !important; } }\nhtml[data-contrast=high] { --navy: #050b15; --muted: #24334a; --line: #728099; --paper: #e9edf3; }\n.navbar a.mobile-toggle { display: none; }\n.card img { margin-bottom: .8rem; border-radius: 5px; }\n.card img.avatar { width: 70px; height: 70px; object-fit: cover; }\n.brand a:hover, .announce-item:hover { text-decoration: underline; }\n@media (max-width: 650px) { .navbar.open a.mobile-toggle { display: flex; } }\n.status.valid { background: #e1f3e9; color: #1c6645; }\n\n.chat-log { display: grid; gap: .75rem; max-height: 28rem; overflow-y: auto; padding: .25rem; }\n.chat-message { width: min(90%, 40rem); overflow-wrap: anywhere; }\n.chat-own { justify-self: end; }\n.chat-message .meta { display: block; }\n.chat-message .article-body { white-space: pre-wrap; }\n"}],
["/assets/app.js", {type:"text/javascript; charset=utf-8", body:"const $ = (selector, parent = document) => parent.querySelector(selector);\nconst main = $('#main');\nconst dialog = $('#dialog');\nconst dialogBody = $('#dialog-body');\nconst state = { public: null, user: null, dashboard: null, routeVersion: 0 };\n\nconst glyph = {\n  scale: '<path d=\"M12 3v17m-5 1h10M4 7h16M6 7l-4 8h8L6 7zm12 0-4 8h8l-4-8zM2 15c.4 2 2 3 4 3s3.6-1 4-3m4 0c.4 2 2 3 4 3s3.6-1 4-3\"/>',\n  mail: '<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/>',\n  clock: '<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>',\n  lock: '<rect x=\"5\" y=\"11\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3m-4 4v2\"/>',\n  search: '<circle cx=\"10.8\" cy=\"10.8\" r=\"6.3\"/><path d=\"m16 16 4.2 4.2\"/>',\n  menu: '<path d=\"M3 6h18M3 12h18M3 18h18\"/>',\n  close: '<path d=\"m6 6 12 12M18 6 6 18\"/>',\n  flag: '<path d=\"M4 21V4m0 1c5-3 10 3 16 0v10c-6 3-11-3-16 0\"/>',\n  bell: '<path d=\"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0\"/>',\n  document: '<path d=\"M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6\"/>',\n  user: '<circle cx=\"12\" cy=\"8\" r=\"3.4\"/><path d=\"M5 20v-1a7 7 0 0 1 14 0v1\"/>',\n  users: '<circle cx=\"10\" cy=\"8\" r=\"3\"/><path d=\"M4 20v-1a6 6 0 0 1 12 0v1m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1\"/>',\n  grid: '<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>',\n  download: '<path d=\"M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4\"/>',\n  calendar: '<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M8 3v5m8-5v5M3 10h18m-13 5h2m4 0h2\"/>',\n  message: '<path d=\"M4 4h16v12H9l-5 4zM8 8h8m-8 4h5\"/>',\n  shield: '<path d=\"M12 3c3 2 6 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6c2 0 5-1 8-3zM9 12l2 2 4-5\"/>',\n  building: '<path d=\"m3 8 9-5 9 5H3zm1 13h16M6 10v8m4-8v8m4-8v8m4-8v8\"/>',\n  map: '<path d=\"M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z\"/><circle cx=\"12\" cy=\"10\" r=\"2\"/>',\n  print: '<path d=\"M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zm11-2h1\"/>',\n  report: '<path d=\"M4 4v16h16M8 15v2m4-6v6m4-10v10\"/>',\n  image: '<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><circle cx=\"8\" cy=\"9\" r=\"1.5\"/><path d=\"m3 17 5-4 4 3 4-6 5 7\"/>',\n  settings: '<path d=\"M4 6h16M4 12h16M4 18h16m-11-14v4m6 2v4m-7 2v4\"/>'\n};\nconst icon = (name) => `<svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">${glyph[name] || glyph.document}</svg>`;\nconst escape = (value = '') => String(value ?? '').replace(/[&<>\"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\nconst plain = (value) => `<div class=\"article-body\">${escape(value)}</div>`;\nconst route = (path) => `#/${path}`;\nconst href = (value) => /^https:\\/\\//i.test(value || '') ? escape(value) : '';\nconst action = (label, path, theme = 'primary', mark = '') => `<a class=\"button ${theme}\" href=\"${route(path)}\">${mark ? icon(mark) : ''}${escape(label)}</a>`;\nconst link = (label, path) => `<a class=\"text-link\" href=\"${route(path)}\">${escape(label)}</a>`;\nconst titleCase = (value = '') => String(value).replace(/(^| )\\w/g, (s) => s.toUpperCase());\nconst badge = (value = '') => `<span class=\"status ${String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-')}\">${escape(titleCase(value))}</span>`;\nconst empty = (message) => `<p class=\"empty\">${escape(message)}</p>`;\nconst humanDate = (value) => {\n  if (!value) return '—';\n  const d = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);\n  return Number.isNaN(+d) ? '—' : new Intl.DateTimeFormat('en-IN', {day:'2-digit',month:'short',year:'numeric', timeZone:'Asia/Kolkata'}).format(d);\n};\nconst params = (obj) => new URLSearchParams(obj).toString();\n\nasync function api(path, options = {}) {\n  const { data, ...rest } = options;\n  const headers = new Headers(rest.headers);\n  if (data && !(data instanceof FormData)) headers.set('Content-Type', 'application/json');\n  const response = await fetch(`/api/${path}`, {\n    ...rest, headers, credentials: 'same-origin',\n    body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined\n  });\n  const result = await response.json().catch(() => ({}));\n  if (!response.ok) throw new Error(result.error || 'The request could not be completed. Please try again.');\n  return result;\n}\n\nfunction toast(message) {\n  $('#toast').textContent = message;\n  clearTimeout(toast.timer);\n  toast.timer = setTimeout(() => { $('#toast').textContent = ''; }, 4300);\n}\n\nfunction openDialog(title, body) {\n  dialogBody.innerHTML = `<div class=\"dialog-head\"><h2 id=\"dialog-title\">${escape(title)}</h2>\n    <button type=\"button\" class=\"icon-button\" data-close aria-label=\"Close dialog\">${icon('close')}</button></div>${body}`;\n  dialog.setAttribute('aria-labelledby', 'dialog-title');\n  if (!dialog.open) dialog.showModal();\n}\n\nconst navigation = [\n  ['','Home'], ['about','About Us'], ['office-bearers','Office Bearers'], ['notices','Notices'],\n  ['directory','Advocate Directory'], ['events','Events & Gallery'], ['downloads','Downloads'], ['contact','Contact']\n];\nconst publicPages = {\n  about: 'About Us', 'office-bearers': 'Office Bearers', committees: 'Committees',\n  notices: 'Notices & Circulars', directory: 'Advocate Directory', events: 'Events & Gallery',\n  downloads: 'Downloads', contact: 'Contact Us', faq: 'Frequently Asked Questions', policies: 'Website Policies',\n  verify: 'Verify a Document', track: 'Track an Application'\n};\nconst serviceItems = [\n  ['user','Advocate Registration','Contact the office to get your member user ID.','register'],\n  ['grid','Advocate Directory','Find authorized advocate profiles.','directory'],\n  ['document','Application Tracking','Check progress with a reference number.','track'],\n  ['download','Forms & Downloads','Find applications and office documents.','downloads'],\n  ['document','Submit a File','Sign in to send a document to the office.','portal/files'],\n  ['shield','Verify a Document','Check a portal-issued document number.','verify']\n];\nconst portalPages = [\n  ['','Notices','bell'],['files','My Uploads','document'],['account','My Account','user'],['chat','Message Admin','message'],['payment','Payments','report']\n];\nconst adminPages = [\n  ['','Overview','grid'],['accounts','Member Accounts','users'],['chat','Member Messages','message'],['payment-link','Payment Setup','settings'],['applications','Applications','document'],['uploads','Advocate Files','document'],['members','Members','users'],\n  ['notices','Notices','bell'],['content','Content & Files','image'],['meetings','Meetings','calendar'],\n  ['grievances','Grievances','message'],['appointments','Appointments','clock'],['documents','Issued Documents','shield'],\n  ['payments','Payments','report'],['reports','Reports','report'],['settings','Settings','settings'],['audit','Audit Log','lock']\n];\n\nconst entries = (type) => (state.public?.entries || []).filter((entry) => entry.type === type);\nconst setting = (key) => state.public?.settings?.[key] || '';\nconst institutionName = () => setting('name') || 'District Court Bar Association';\nconst staff = () => (state.user?.role && state.user.role !== 'advocate');\nconst permissions = (key) => state.user?.permissions?.includes(key) || state.user?.role === 'superadmin';\n\nfunction brand() {\n  const logo = href(setting('logo_url'));\n  return `<a href=\"${route('')}\" class=\"brand\"><span class=\"brand-mark\">${logo ? `<img src=\"${logo}\" alt=\"\">` : icon('scale')}</span>\n    <span class=\"brand-copy\"><span class=\"brand-title\">${escape(institutionName())}</span><span class=\"brand-sub\">Bar Association &amp; Member Services</span></span></a>`;\n}\n\nfunction renderChrome(page = '', sub = '') {\n  const advocate = state.user?.role === 'advocate';\n  const activePage = advocate && page === 'portal' && sub ? page + '/' + sub : page;\n  const menu = advocate ? [['portal','Notices'],['portal/files','My Uploads']] : navigation;\n  const preview = state.public?.preview;\n  const portalLabel = staff() ? 'Office Dashboard' : advocate ? 'Advocate Portal' : 'Advocate Login';\n  $('#masthead').innerHTML = `<header>\n    <div class=\"topbar\"><div class=\"wrap\"><div class=\"topbar-left\">\n      <span>${icon('clock')} ${escape(setting('hours') || 'Office hours')}</span>\n      ${preview ? '<span class=\"preview-state\">Preview · Sample records</span>' : ''}\n    </div><div class=\"topbar-right\">${advocate ? '<button type=\"button\" data-logout>Sign out</button>' : `<a href=\"${route('contact')}\">${icon('mail')} Contact office</a>`}\n    <button type=\"button\" data-font aria-label=\"Toggle larger text\">A+</button><button type=\"button\" data-contrast aria-label=\"Toggle high contrast\">Contrast</button></div></div></div>\n    <div class=\"brandbar\"><div class=\"wrap\">${brand()}<div class=\"head-actions\">\n      <button type=\"button\" class=\"icon-button\" data-search aria-label=\"Search the website\">${icon('search')}</button>\n      ${action(portalLabel, staff() ? 'admin' : state.user ? 'portal' : 'login', 'primary', 'lock')}\n      <button type=\"button\" class=\"icon-button mobile-toggle\" data-menu aria-label=\"Toggle navigation\" aria-expanded=\"false\" aria-controls=\"primary-nav\">${icon('menu')}</button>\n    </div></div></div>\n    <nav class=\"navbar\" id=\"primary-nav\" aria-label=\"Main navigation\"><div class=\"wrap\">\n      ${menu.map(([url,label]) => `<a href=\"${route(url)}\" ${activePage === url ? 'aria-current=\"page\"' : ''}>${label}</a>`).join('')}\n      <a class=\"mobile-toggle\" href=\"${route(staff() ? 'admin' : state.user ? 'portal' : 'login')}\">${portalLabel}</a>\n    </div></nav></header>`;\n  if (advocate) {\n    $('#footer').innerHTML = `<div class=\"site-footer\"><div class=\"wrap\"><div class=\"foot-bottom\">© ${new Date().getFullYear()} ${escape(institutionName())}</div></div></div>`;\n    return;\n  }\n  const footLinks = (pairs) => pairs.map(([label, path]) => `<a href=\"${route(path)}\">${escape(label)}</a>`).join('');\n  $('#footer').innerHTML = `<div class=\"site-footer\"><div class=\"wrap\"><div class=\"foot-grid\">\n    <div class=\"foot-brand\">${brand()}<p>${escape(setting('footer_text') || 'Information, membership services and office resources for the Bar Association.')}</p></div>\n    <div><h3>Association</h3><div class=\"foot-links\">${footLinks([['About us','about'],['Office bearers','office-bearers'],['Committees','committees'],['Events & gallery','events']])}</div></div>\n    <div><h3>Resources</h3><div class=\"foot-links\">${footLinks([['Forms & downloads','downloads'],['Verify a document','verify'],['Frequently asked questions','faq'],['Website policies','policies']])}</div></div>\n    <div><h3>Office</h3><div class=\"foot-links\">${footLinks([['Contact us','contact'],['Office sign-in','office-login']])}\n      ${entries('link').slice(0,4).filter((x) => href(x.url)).map((x) => `<a href=\"${href(x.url)}\" rel=\"noopener noreferrer\">${escape(x.title)}</a>`).join('')}</div></div>\n  </div><div class=\"foot-bottom\"><span>© ${new Date().getFullYear()} ${escape(institutionName())}</span>\n    <span>${preview ? 'Private preview for evaluation. Use sample information only.' : 'Maintained by the Bar Association office.'}</span></div></div></div>`;\n}\n\nfunction initials(value) {\n  return escape(String(value || 'BA').split(/\\s+/).slice(0,2).map((piece) => piece[0]).join(''));\n}\nfunction dateTile(value) {\n  const formatted = humanDate(value).split(' ');\n  return `<span class=\"date-tile\" aria-label=\"${escape(humanDate(value))}\"><span>${escape(formatted[0])}</span><span>${escape(formatted[1] || '')}</span></span>`;\n}\nfunction noticeRows(notices) {\n  return notices.length ? `<div class=\"notice-board\">${notices.map((item) => `<a class=\"notice-row\" href=\"${route('notices/' + item.id)}\">\n    ${dateTile(item.event_date || item.published_at || item.created_at)}\n    <span class=\"notice-copy\"><strong>${escape(item.title)}</strong><span>${escape(item.category || 'Notice')}</span></span>\n    ${icon(item.file_id ? 'download' : 'document')}\n  </a>`).join('')}</div>` : empty('No notices match this selection.');\n}\n\nfunction home() {\n  const notices = entries('notice').filter((item) => item.status !== 'archived');\n  const featured = notices.find((item) => item.category === 'Announcement') || notices[0];\n  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());\n  const upcoming = [...entries('event'), ...entries('meeting')].filter((item) => (item.event_date || '') >= today)\n    .sort((a,b) => a.event_date.localeCompare(b.event_date)).slice(0,3);\n  const copy = setting('welcome_title') || 'District Court Bar Association';\n  const welcomeParts = copy === 'District Court Bar Association' ? 'District Court<br>Bar Association' : escape(copy);\n  main.innerHTML = `<section class=\"hero\"><svg class=\"hero-photo\" aria-hidden=\"true\" viewBox=\"0 0 597 335\" preserveAspectRatio=\"xMidYMid slice\"><image href=\"/assets/patna-high-court.jpg\" width=\"335\" height=\"597\" transform=\"translate(0 335) rotate(-90)\"/></svg><div class=\"wrap\"><div class=\"hero-copy\">\n    <div class=\"eyebrow\">${escape(setting('welcome_label') || 'Bar Association & Member Services')}</div>\n    <h1>${welcomeParts}</h1><p class=\"description\">${escape(setting('welcome_body') || 'Access notices, membership services and essential office resources in one place.')}</p>\n    <div class=\"actions\">${action('Get a Member Account','register','gold','user')}${action('View Latest Notices','notices','light-outline','document')}</div>\n  </div></div></section>\n  ${featured ? `<div class=\"announcement\"><div class=\"wrap\"><span class=\"announce-label\">${icon('bell')} Latest announcement</span>\n    <a class=\"announce-item\" href=\"${route('notices/' + featured.id)}\">${escape(featured.title)}</a>${link('Read notice','notices/' + featured.id)}</div></div>` : ''}\n  <section class=\"section\"><div class=\"wrap home-grid\">\n    <div><div class=\"section-top\"><div><h2>Notices &amp; Circulars</h2><p>Announcements and updates from the office</p></div>${link('All notices','notices')}</div>${noticeRows(notices.slice(0,4))}</div>\n    <div><div class=\"section-top\"><div><h2>Quick Services</h2><p>Find the service you need</p></div></div><div class=\"services-grid\">\n      ${serviceItems.map(([mark, label, desc, path]) => `<a class=\"service-card\" href=\"${route(path)}\"><span class=\"service-icon\">${icon(mark)}</span><span><strong>${label}</strong><p>${desc}</p></span></a>`).join('')}\n    </div></div>\n  </div></section>\n  <section class=\"section tint\"><div class=\"wrap\"><div class=\"section-top\"><div><h2>Meetings &amp; Events</h2><p>Upcoming meetings, workshops and association events</p></div>${link('Events calendar','events')}</div>\n    ${upcoming.length ? `<div class=\"cards\">${upcoming.map(eventCard).join('')}</div>` : empty('The office has no upcoming events listed.')}\n  </div></section>\n  <section class=\"section\"><div class=\"wrap split\"><div><h2>About the Association</h2><p class=\"muted\">${escape(setting('introduction') || 'The association supports its members through office administration, meetings and member services.')}</p>${link('About the association','about')}</div>\n  <div class=\"card\"><span class=\"service-icon\">${icon('map')}</span><h3>Contact the office</h3><p class=\"muted\">${escape(setting('address') || 'Contact details will be published by the association office.')}</p>${link('Office details and enquiries','contact')}</div></div></section>`;\n}\n\nfunction pageShell(title, subtitle, body, breadcrumb = title) {\n  main.innerHTML = `<header class=\"page-top\"><div class=\"wrap\"><nav class=\"breadcrumb\" aria-label=\"Breadcrumb\"><a href=\"${route('')}\">Home</a><span aria-hidden=\"true\">›</span><span aria-current=\"page\">${escape(breadcrumb)}</span></nav>\n    <h1>${escape(title)}</h1>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}</div></header><div class=\"wrap content\">${body}</div>`;\n}\nfunction field(label, name, options = {}) {\n  const { type = 'text', value = '', required = true, full = false, list, attrs = '' } = options;\n  const opt = (required ? ' required' : '') + (attrs ? ` ${attrs}` : '');\n  const element = list ? `<select name=\"${name}\"${opt}>${list.map((entry) => {\n    const [key, text] = Array.isArray(entry) ? entry : [entry, entry];\n    return `<option value=\"${escape(key)}\"${key === value ? ' selected' : ''}>${escape(text)}</option>`;\n  }).join('')}</select>` : type === 'textarea' ? `<textarea name=\"${name}\" ${attrs.includes('maxlength=') ? '' : 'maxlength=\"5000\"'}${opt}>${escape(value)}</textarea>` :\n    `<input type=\"${type}\" name=\"${name}\"${type === 'file' ? '' : ` value=\"${escape(value)}\"`}${opt}>`;\n  return `<label${full ? ' class=\"full\"' : ''}>${escape(label)}${element}</label>`;\n}\nfunction checkbox(label, name, checked = false, attrs = '') {\n  return `<label class=\"check full\"><input type=\"checkbox\" name=\"${name}\"${checked ? ' checked' : ''} ${attrs}>${escape(label)}</label>`;\n}\nfunction form(key, fields, label, options = '') {\n  return `<form class=\"form-grid\" data-form=\"${key}\" ${options}>${fields}<p class=\"error full\" data-error role=\"alert\"></p><div class=\"actions full\"><button class=\"button primary\" type=\"submit\">${escape(label)}</button></div></form>`;\n}\nfunction fileControl(label = 'Supporting document (optional)', required = false) {\n  return field(label,'file',{type:'file',required,full:true,attrs:'accept=\".pdf,.png,.jpg,.jpeg\" aria-describedby=\"file-help\"'}) + '<p class=\"meta full\" id=\"file-help\">PDF, PNG or JPEG, up to 3 MB.</p>';\n}\nfunction fileLink(id, label = 'Download file') {\n  return id ? `<a class=\"button small outline\" href=\"/api/files/${encodeURIComponent(id)}\" download>${icon('download')}${escape(label)}</a>` : '';\n}\nfunction eventCard(item) {\n  const photo = item.file_id && /^(image|gallery)/.test(item.type) ? `<img src=\"/api/files/${encodeURIComponent(item.file_id)}\" alt=\"${escape(item.title)}\" loading=\"lazy\">` : href(item.url) && item.type === 'gallery' ? `<img src=\"${href(item.url)}\" alt=\"${escape(item.title)}\" loading=\"lazy\">` : '';\n  return `<article class=\"card\">${photo || `<div class=\"service-icon\">${icon(item.type === 'gallery' ? 'image' : 'calendar')}</div>`}\n    <h3>${escape(item.title)}</h3><p class=\"muted\">${escape(item.body)}</p>\n    ${item.event_date ? `<p class=\"meta event-time\">${humanDate(item.event_date)}${item.subtitle ? ` · ${escape(item.subtitle)}` : ''}</p>` : ''}\n    ${item.type === 'meeting' && item.file_id ? fileLink(item.file_id,'Meeting document') : ''}</article>`;\n}\n\nfunction publicView(page, sub = '', query = {}) {\n  if (page === '') return home();\n  if (page === 'about') {\n    const sections = entries('about');\n    return pageShell(publicPages[page], setting('introduction'), `<div class=\"content-narrow stack\">\n      ${sections.length ? sections.map((x) => `<article class=\"card\"><h3>${escape(x.title)}</h3>${plain(x.body)}</article>`).join('') : empty('The office has not published association information yet.')}\n      <div class=\"actions\">${action('Office Bearers','office-bearers','outline')}${action('Committees','committees','outline')}</div></div>`);\n  }\n  if (['office-bearers','committees'].includes(page)) {\n    const rows = entries(page === 'committees' ? 'committee' : 'officer');\n    return pageShell(publicPages[page], 'Profiles and information approved for public display.', rows.length ? `<div class=\"cards\">${rows.map((x) => `<article class=\"card\">\n      ${x.file_id ? `<img class=\"avatar\" src=\"/api/files/${encodeURIComponent(x.file_id)}\" alt=\"\" loading=\"lazy\">` : `<span class=\"service-icon\">${page === 'committees' ? icon('users') : initials(x.title)}</span>`}\n      <h3>${escape(x.title)}</h3>${x.subtitle ? `<p class=\"meta\">${escape(x.subtitle)}</p>` : ''}${plain(x.body)}</article>`).join('')}</div>` : empty('No approved entries are available.'));\n  }\n  if (page === 'notices') {\n    if (sub) {\n      const item = entries('notice').find((x) => x.id === sub);\n      if (!item) return pageShell('Notice unavailable','',empty('This notice is unavailable.') + link('All notices','notices'));\n      return pageShell(item.title, `${item.category || 'Notice'} · ${humanDate(item.event_date || item.published_at)}`, `<article class=\"content-narrow stack\">${plain(item.body)}\n        <div class=\"actions\">${fileLink(item.file_id,'Download attachment')}<a class=\"button outline\" download href=\"/api/public/notice/${encodeURIComponent(item.id)}.pdf\">${icon('download')} Download notice PDF</a>\n        <button type=\"button\" class=\"button outline\" data-print>${icon('print')} Print</button>${link('All notices','notices')}</div></article>`, 'Notices & Circulars');\n    }\n    const notices = entries('notice');\n    const categories = ['', ...new Set(notices.map((x) => x.category).filter(Boolean))];\n    const search = `<form class=\"filter-bar\" data-public-filter=\"notices\">\n      ${field('Search notices','q',{value:query.q,required:false})}${field('Category','category',{required:false,value:query.category,list:categories.map((x) => [x,x || 'All categories'])})}\n      ${field('From date','date',{value:query.date,type:'date',required:false})}${field('Publication','archive',{value:query.archive || '',list:[['','Current notices'],['yes','Archived notices']],required:false})}\n      <button class=\"button primary\" type=\"submit\">Search</button></form>`;\n    const matches = notices.filter((x) => (query.archive === 'yes') === (x.status === 'archived')\n      && (!query.q || `${x.title} ${x.body} ${x.category}`.toLowerCase().includes(query.q.toLowerCase()))\n      && (!query.category || x.category === query.category) && (!query.date || (x.event_date || x.published_at || '') >= query.date));\n    return pageShell(publicPages[page], 'Search office notices, meetings and announcements.', search + noticeRows(matches));\n  }\n  if (page === 'directory') return directoryView(sub, query);\n  if (page === 'events') {\n    const rows = [...entries('event'), ...entries('meeting')].sort((a,b) => (b.event_date || '').localeCompare(a.event_date || ''));\n    const gallery = entries('gallery');\n    return pageShell(publicPages[page], 'Browse association meetings, seminars, workshops and published photographs.',\n      (rows.length ? `<div class=\"cards\">${rows.map(eventCard).join('')}</div>` : empty('No events have been published.'))\n      + `<section class=\"section\"><h2>Gallery</h2>${gallery.length ? `<div class=\"cards\">${gallery.map(eventCard).join('')}</div>` : empty('No gallery photographs have been published.')}</section>`);\n  }\n  if (page === 'downloads') {\n    const list = entries('download');\n    const categories = [...new Set(list.map((x) => x.category).filter(Boolean))];\n    const search = `<form class=\"filter-bar\" data-public-filter=\"downloads\">${field('Search forms','q',{value:query.q,required:false})}\n      ${field('Category','category',{value:query.category,required:false,list:[['','All categories'],...categories]})}<button class=\"button primary\" type=\"submit\">Search</button></form>`;\n    const matches = list.filter((x) => (!query.category || x.category === query.category)\n      && (!query.q || `${x.title} ${x.body}`.toLowerCase().includes(query.q.toLowerCase())));\n    return pageShell(publicPages[page], 'Application forms, office resources and approved reference material.',\n      search + (matches.length ? `<div class=\"cards\">${matches.map((x) => `<article class=\"card\"><span class=\"service-icon\">${icon('document')}</span><h3>${escape(x.title)}</h3>\n      <p class=\"meta\">${escape(x.category)}</p><p class=\"muted\">${escape(x.body)}</p>${x.file_id ? fileLink(x.file_id) : `<a class=\"button small outline\" href=\"/api/public/download/${encodeURIComponent(x.id)}.pdf\" download>${icon('download')} Download PDF</a>`}</article>`).join('')}</div>` : empty('No documents match this selection.')));\n  }\n  if (page === 'contact') {\n    const map = href(setting('map_url'));\n    const phone = setting('phone');\n    const email = setting('email');\n    return pageShell(publicPages[page], 'Contact the association office or send an enquiry.', `<div class=\"split\"><section class=\"card\">\n      <h2>Office details</h2><p>${escape(setting('address') || 'Office address pending publication.')}</p><p>${icon('clock')} ${escape(setting('hours') || 'Hours pending publication.')}</p>\n      ${email ? `<p>${icon('mail')} <a href=\"mailto:${escape(email)}\">${escape(email)}</a></p>` : ''}\n      ${phone ? `<p><a href=\"tel:${escape(phone.replace(/[^+0-9]/g,''))}\">${escape(phone)}</a></p>` : ''}\n      ${map ? `<p><a class=\"text-link\" href=\"${map}\" rel=\"noopener noreferrer\">View location map</a></p>` : ''}</section><section class=\"card\"><h2>Send an enquiry</h2>\n      ${form('enquiry',field('Full name','name') + field('Email address','email',{type:'email'}) + field('Subject','subject',{full:true}) + field('Message','message',{type:'textarea',full:true}),'Submit enquiry')}</section></div>`);\n  }\n  if (page === 'faq' || page === 'policies') {\n    const rows = entries(page === 'faq' ? 'faq' : 'policy');\n    return pageShell(publicPages[page], page === 'faq' ? 'Common questions about membership and office services.' : 'Website policy information and institutional approval status.', `<div class=\"content-narrow stack\">\n      ${rows.length ? rows.map((x) => `<details class=\"faq\"><summary>${escape(x.title)}</summary><p class=\"article-body\">${escape(x.body)}</p></details>`).join('') : empty('No entries have been published.')}</div>`);\n  }\n  if (['verify','track'].includes(page)) {\n    const verify = page === 'verify';\n    return pageShell(publicPages[page], verify ? 'Enter the verification code printed on the document.' : 'Enter the reference number and account email used on the application.',\n      `<section class=\"card form-box\"><div class=\"stack\">${form(page,\n        field(verify ? 'Verification code' : 'Application reference number','reference',{full:true,value:query.reference || '',attrs:'autocomplete=\"off\" maxlength=\"100\"'}) +\n        (verify ? '' : field('Account email','email',{type:'email',full:true})), verify ? 'Verify document' : 'Check status')}<div id=\"lookup-result\" aria-live=\"polite\"></div></div></section>`);\n  }\n  return pageShell('Page unavailable','',empty('Choose a page from the main navigation.'));\n}\n\nasync function directoryView(sub, query) {\n  const stamp = state.routeVersion;\n  pageShell(publicPages.directory, 'Search listings that the office has approved for public display.', '<div class=\"loading\" role=\"status\">Loading directory…</div>');\n  const result = await api(`directory${sub ? '/' + encodeURIComponent(sub) : '?' + params(query)}`);\n  if (state.routeVersion !== stamp) return;\n  if (sub) {\n    const x = result.member;\n    return pageShell(x.name, 'Public advocate directory entry', `<section class=\"card content-narrow\"><span class=\"service-icon\">${icon('user')}</span><p>Enrollment number <strong>${escape(x.enrollment)}</strong></p>\n      <p>Membership number <strong>${escape(x.membership)}</strong></p><p>Category <strong>${escape(x.category || 'General')}</strong></p>${link('Advocate directory','directory')}</section>`, 'Advocate Directory');\n  }\n  const filters = `<form class=\"filter-bar\" data-public-filter=\"directory\">${field('Name or reference number','q',{value:query.q,required:false})}\n    ${field('Category','category',{value:query.category,required:false,list:[['','All categories'],...result.categories]})}\n    <button class=\"button primary\" type=\"submit\">Search</button></form>`;\n  const data = result.members.map((x) => [link(x.name,'directory/' + x.id), escape(x.enrollment),escape(x.membership),escape(x.category || 'General')]);\n  pageShell(publicPages.directory, 'Search by name, enrollment number, membership number or category.',\n    filters + table(['Advocate','Enrollment number','Membership number','Category'],data,'No approved advocate listings match this search.'));\n}\n\nfunction table(headers, rows, message = 'No records found.') {\n  return rows.length ? `<div class=\"table-frame\"><table><thead><tr>${headers.map((label) => `<th scope=\"col\">${escape(label)}</th>`).join('')}</tr></thead>\n    <tbody>${rows.map((row) => `<tr>${row.map((value) => `<td>${value ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty(message);\n}\n\nfunction authView(page) {\n  const office = page === 'office-login';\n  if (page === 'register') {\n    if (state.user && !staff()) return navigate('portal');\n    if (staff()) return navigate('admin');\n    return pageShell('Member Registration','Contact the Bar Association office to register.',\n      `<section class=\"card form-box stack\"><p>The administrator will give you a user ID and a temporary password. Use them to sign in, then change your password under My Account.</p>\n      ${setting('phone') ? `<p>Office phone ${escape(setting('phone'))}</p>` : ''}\n      ${setting('email') ? `<p>Office email ${escape(setting('email'))}</p>` : ''}\n      ${action('Member Sign-in','login')}</section>`);\n  }\n  if (['login','office-login'].includes(page) && state.user && (office === Boolean(staff()))) return navigate(office ? 'admin' : 'portal');\n  if (page === 'recover') {\n    return pageShell('Reset Password','Request a reset link for an advocate account.', `<section class=\"card form-box stack\">\n      ${form('recovery',field('Email address','email',{type:'email',full:true}),'Request reset link')}${link('Return to sign-in','login')}</section>`);\n  }\n  if (page === 'reset') {\n    const token = new URLSearchParams(location.hash.split('?')[1] || '').get('token') || '';\n    return pageShell('Choose a New Password','',`<section class=\"card form-box\">${form('reset',`<input type=\"hidden\" name=\"token\" value=\"${escape(token)}\">` + field('New password','password',{type:'password',full:true,attrs:'minlength=\"12\" autocomplete=\"new-password\"'}),'Save password')}</section>`);\n  }\n  pageShell(office ? 'Office Sign-in' : 'Advocate Login',\n    office ? 'Authorized office staff can sign in to manage records and publications.' : 'Sign in to read notices and submit your documents.',\n    `<section class=\"card form-box stack\">${form(office ? 'office-login' : 'login',\n    (office ? field('Email address','email',{type:'email',full:true,attrs:'autocomplete=\"username\"'}) :\n    field('User ID or registered email','login',{full:true,attrs:'autocomplete=\"username\" maxlength=\"254\"'})) +\n    field('Password','password',{type:'password',full:true,attrs:'autocomplete=\"current-password\"'}) +\n    (office ? field('Authenticator code','otp',{full:true,attrs:'inputmode=\"numeric\" autocomplete=\"one-time-code\" pattern=\"[0-9]{6}\"'}) : ''),'Sign in')}\n    ${office ? '' : `<div class=\"actions\">${link('Get a member account','register')}${link('Forgot password?','recover')}</div>`}</section>`);\n}\n\nfunction navigate(path) {\n  const hash = route(path);\n  if (location.hash === hash) void render();\n  else location.hash = hash;\n}\n\nconst grievanceStatuses = ['Submitted','Under review','Assigned','Awaiting information','Resolved','Closed','Rejected'];\nconst applicationStatuses = ['Under review','Correction requested','Approved','Rejected'];\nconst roleName = {\n  superadmin: 'Super Administrator', president: 'President / Chairman', secretary: 'Secretary / Office In-charge', staff: 'Office Staff', advocate: 'Advocate / Member'\n};\nconst contentTypes = {\n  notice: 'Notice', download: 'Download', officer: 'Office bearer', committee: 'Committee', event: 'Event', gallery: 'Gallery image',\n  about: 'About section', faq: 'FAQ', link: 'External link', policy: 'Website policy', meeting: 'Meeting', archive: 'Private archive'\n};\nconst settingsFields = {\n  name:'Association name', court:'Court name', introduction:'Association introduction', address:'Office address', hours:'Office hours',\n  phone:'Office phone', email:'Office email', map_url:'Location map URL', logo_url:'Logo URL', welcome_title:'Homepage title',\n  welcome_label:'Homepage label', welcome_body:'Homepage welcome text', footer_text:'Footer description',\n  signatory:'Authorized signatory and designation', document_footer:'Document footer', membership_fee:'Membership fee in rupees',\n  renewal_fee:'Renewal fee in rupees', registration_fields:'Optional membership fields (comma-separated keys)', notification_submission:'Application submission template',\n  notification_review:'Application review template', notification_grievance:'Grievance update template', notification_payment:'Payment confirmation template'\n};\nconst officePermission = {\n  applications:'applications', uploads:'applications', members:'members', notices:'content', content:'content', meetings:'content', grievances:'grievances',\n  appointments:'appointments', documents:'documents', payments:'payments', reports:'reports', settings:'settings', audit:'audit'\n};\nconst money = (paisa) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(paisa || 0) / 100);\nconst objectRows = (value) => Object.entries(value || {}).filter(([,x]) => x).map(([key,x]) => [titleCase(key.replaceAll('_',' ')),escape(x)]);\nconst versionLabel = (entry) => entry.status === 'scheduled' ? `Scheduled for ${humanDate(entry.published_at)}` : titleCase(entry.status);\nconst dashboardTitle = (office, sub) => (office ? adminPages : portalPages).find(([id]) => id === sub)?.[1] || 'Overview';\n\nasync function dashboardView(office, sub, query) {\n  if (!state.user) return navigate(office ? 'office-login' : 'login');\n  if (office !== Boolean(staff())) return navigate(office ? 'portal' : 'admin');\n  const stamp = state.routeVersion;\n  pageShell(office ? 'Office Dashboard' : 'Advocate Portal', '', '<p role=\"status\">Loading dashboard…</p>');\n  const base = office ? 'admin' : 'portal';\n  const memberAdminPages = ['accounts','chat','payment-link'];\n  const nav = office ? adminPages.filter(([id]) => !id || (memberAdminPages.includes(id)\n    ? state.user.role === 'superadmin' : permissions(officePermission[id]))) : portalPages;\n  const allowed = nav.some(([id]) => id === sub);\n  let data = {};\n  if (allowed) {\n    const paging = '?' + params(query);\n    if (office && memberAdminPages.includes(sub)) {\n      data = await api('admin/' + sub + (sub === 'chat' && query.member ? '/' + encodeURIComponent(query.member) : '') + paging);\n    } else if (office) {\n      data = await api('admin');\n      if (state.routeVersion === stamp) state.dashboard = data;\n    } else if (sub === 'chat') data = await api('chat' + paging);\n    else if (sub === 'payment') data = await api('member-payment');\n    else if (sub === 'files') data = await api('dashboard');\n  }\n  if (state.routeVersion !== stamp) return;\n  const title = dashboardTitle(office, sub);\n  const body = !allowed ? empty('This account does not have access to this section.') :\n    office && memberAdminPages.includes(sub) ? memberAdminBody(sub,data,query) :\n    office ? officeBody(sub,data) : memberBody(sub,data,query);\n  pageShell(office ? 'Office Dashboard' : 'Advocate Portal', `${state.user.name} · ${roleName[state.user.role] || 'Office account'}`,\n  `<div class=\"portal-layout\"><nav class=\"portal-nav\" aria-label=\"${office ? 'Office' : 'Advocate'} dashboard\">\n    ${nav.map(([id,label,mark]) => `<a href=\"${route(base + (id ? '/' + id : ''))}\" ${sub === id ? 'aria-current=\"page\"' : ''}>${icon(mark)}${escape(label)}</a>`).join('')}</nav>\n    <section><div class=\"portal-head\"><h2>${escape(title)}</h2><button type=\"button\" class=\"button small outline\" data-logout>Sign out</button></div>${body}</section></div>`);\n  if (allowed && sub === 'chat' && !query.before && (!office || query.member)) {\n    refreshChat($('.chat-log'),office ? 'admin/chat/' + encodeURIComponent(query.member) : 'chat',data,office,stamp);\n  }\n\n}\n\nfunction documentTable(rows, office = false) {\n  return table(['Document','Number','Issued','Status','Actions'], rows.map((x) => [\n    escape(x.kind),`<span class=\"verified\">${escape(x.number)}</span>`,humanDate(x.created_at),badge(x.status),\n    `<div class=\"actions\"><a class=\"button small outline\" href=\"/api/certificates/${encodeURIComponent(x.id)}.pdf\" download>PDF</a>\n    ${link('Verify','verify?' + params({ reference:x.token }))}${office && x.status === 'valid' ? `<button type=\"button\" class=\"button small danger\" data-open=\"revoke\" data-id=\"${escape(x.id)}\">Revoke</button>` : ''}</div>`\n  ]), 'There are no issued documents to display.');\n}\nconst reviewButton = (kind, id, label = 'View') => `<button type=\"button\" class=\"button small outline\" data-open=\"${kind}\" data-id=\"${escape(id)}\">${label}</button>`;\nconst appRows = (rows) => rows.map((x) => [\n  escape(x.reference),escape(x.name),escape(x.kind),badge(x.status),humanDate(x.updated_at),\n  reviewButton('application-review',x.id,'Review')\n]);\nconst grievanceRows = (rows) => rows.map((x) => [\n  escape(x.reference),escape(x.category),badge(x.status),humanDate(x.updated_at),\n  reviewButton('grievance-review',x.id,'Review')\n]);\nconst statGrid = (stats) => `<div class=\"stats\">${stats.map(([name,value]) => `<div class=\"stat\"><strong>${escape(value)}</strong><span>${escape(name)}</span></div>`).join('')}</div>`;\nfunction timeline(rows) {\n  return rows?.length ? `<div class=\"stack\">${rows.map((x) => `<div class=\"workflow\"><div>${badge(x.status)} <span class=\"meta\">${humanDate(x.created_at)}</span></div>\n    ${x.message ? `<div class=\"article-body\">${escape(x.message)}</div>` : ''}</div>`).join('')}</div>` : '';\n}\nfunction buttonOpen(label, key, theme = 'primary') {\n  return `<button type=\"button\" class=\"button ${theme}\" data-open=\"${key}\">${escape(label)}</button>`;\n}\nconst passwordField = (label = 'Temporary password') => field(label,'password',{type:'password',attrs:'autocomplete=\"new-password\" minlength=\"12\" maxlength=\"128\"'});\nconst dateTime = (value) => new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Kolkata'});\nfunction pageLinks(path,next) {\n  return `<div class=\"actions\">${action('Latest',path,'outline')}\n    ${next ? action('Next page',path + '?' + params(next),'outline') : ''}</div>`;\n}\nfunction chatMessages(data,admin) {\n  return data.rows.length ? data.rows.map((row) => `<article class=\"card chat-message ${Boolean(row.from_admin) === admin ? 'chat-own' : ''}\">\n      <strong>${row.from_admin ? 'Administrator' : admin ? escape(data.name) : 'You'}</strong>\n      <span class=\"meta\">${escape(dateTime(row.created_at))}</span>\n      <div class=\"article-body\">${escape(row.body)}</div></article>`).join('') : empty('No messages yet.');\n}\n\nfunction refreshChat(log,endpoint,data,admin,stamp) {\n  if (!log) return;\n  log.scrollTop = log.scrollHeight;\n  let latest = data.rows.at(-1)?.sequence;\n  async function refresh() {\n    if (state.routeVersion !== stamp) return;\n    if (!document.hidden) {\n      const status = $('[data-chat-status]');\n      try {\n        const current = await api(endpoint);\n        if (state.routeVersion !== stamp) return;\n        const sequence = current.rows.at(-1)?.sequence;\n        if (sequence !== latest) {\n          latest = sequence;\n          const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 32;\n          log.innerHTML = chatMessages(current,admin);\n          if (atEnd) log.scrollTop = log.scrollHeight;\n        }\n        status.textContent = '';\n      } catch (problem) {\n        if (state.routeVersion !== stamp) return;\n        status.textContent = problem.message;\n      }\n    }\n    setTimeout(refresh,12000);\n  }\n  setTimeout(refresh,12000);\n}\n\nfunction messageBox(data,query,admin = false) {\n  const path = admin ? 'admin/chat?' + params({member:query.member}) : 'portal/chat';\n  const older = path + (admin ? '&' : '?') + params({before:data.older});\n  return `<div class=\"stack\">\n    ${admin ? `<div>${action('Back to inbox','admin/chat','outline')}</div><h3>${escape(data.name)}</h3>` : ''}\n    <div class=\"actions\">${action('Refresh messages',path,'outline')}${data.older ? action('Older messages',older,'outline') : ''}</div>\n    <div class=\"chat-log\" aria-label=\"Conversation\">${chatMessages(data,admin)}</div>\n    <p class=\"meta\" data-chat-status role=\"status\"></p>\n    ${form(admin ? 'admin-chat-send' : 'chat-send',\n      (admin ? hidden('id',query.member) : '') + field('Message','message',{type:'textarea',full:true,attrs:'maxlength=\"2000\" rows=\"3\"'}),'Send message')}\n    </div>`;\n}\nfunction memberAdminBody(sub,data,query) {\n  if (sub === 'chat') {\n    if (query.member) return messageBox(data,query,true);\n    return table(['Member','Last message','Conversation'],data.rows.map((row) => [\n      escape(row.name),escape(dateTime(row.activity)),link('Open messages','admin/chat?' + params({member:row.id}))\n    ]),'No member messages yet.') + pageLinks('admin/chat',data.next);\n  }\n  if (sub === 'payment-link') return `<section class=\"card stack\">\n    <p>Paste the HTTPS checkout link issued by your payment provider. Members will see it under Payments. Confirm payments in your provider dashboard.</p>\n    ${form('payment-link',field('Hosted checkout URL','url',{type:'url',value:data.url,required:false,full:true,attrs:'maxlength=\"1000\"'}),'Save payment link')}\n    </section>`;\n  return `<div class=\"stack\"><section class=\"card\">\n    <h3>Register a Member</h3>\n    ${form('account-new',field('Full name','name',{attrs:'maxlength=\"120\"'}) +\n      field('Email','email',{type:'email',attrs:'maxlength=\"254\"'}) + field('Mobile','phone',{type:'tel',attrs:'pattern=\"[+]?[0-9]{10,15}\"'}) +\n      passwordField(),'Create member account')}\n    </section>\n    ${table(['Name','User ID and Email','Last Member Update','Access','Actions'],data.rows.map((row) => [\n      escape(row.name),`<code>${escape(row.id)}</code><br>${escape(row.email)}`,escape(dateTime(row.activity)),badge(row.enabled ? 'Active' : 'Paused'),\n      `<div class=\"stack\">${form('account-status',hidden('id',row.id) + hidden('enabled',row.enabled ? '0' : '1'),row.enabled ? 'Pause' : 'Resume')}\n      ${link('Open chat','admin/chat?' + params({member:row.id}))}\n      ${reviewButton('account-password',row.id,'Set temporary password')}</div>`\n    ]),'No member accounts yet.')}\n    ${pageLinks('admin/accounts',data.next)}</div>`;\n}\n\nfunction memberBody(sub, data, query) {\n  if (sub === 'chat') return messageBox(data,query);\n  if (sub === 'payment') return data.url ? `<section class=\"card stack\"><p>Continue to the payment provider’s checkout.</p>\n    <div><a class=\"button primary\" href=\"${escape(data.url)}\" rel=\"noreferrer\">Open checkout</a></div></section>` : empty('Online payments are awaiting office setup.');\n  if (sub === 'account') return `<section class=\"card stack\"><p>User ID <code>${escape(state.user.id)}</code><br>Registered email ${escape(state.user.email)}</p>\n    ${form('member-password',field('Current password','current_password',{type:'password',attrs:'autocomplete=\"current-password\" maxlength=\"128\"'}) +\n    passwordField('New password'),'Change password')}</section>`;\n  if (sub === 'files') return `<div class=\"stack\"><section class=\"card\"><h3>Send a Document to the Office</h3>\n    ${previewNote()}${form('advocate-upload',fileControl('Your document',true),'Submit file')}</section>\n    <h3>Submitted Files</h3>${memberFileTable(data.files)}</div>`;\n  const notices = entries('notice').filter((item) => item.status !== 'archived');\n  return `<div class=\"stack\">${noticeRows(notices.slice(0,12))}\n    <div>${action('Browse All Notices','notices','outline')}</div></div>`;\n}\n\nfunction memberFileTable(rows = [], office = false) {\n  const owner = (item) => `${escape(item.advocate_name)}<br><span class=\"meta\">${escape(item.advocate_email)}</span>`;\n  return table([...office ? ['Advocate'] : [],'File','Uploaded','Size','Download'],rows.map((item) => [\n    ...office ? [owner(item)] : [],\n    escape(item.name),humanDate(item.created_at),`${Math.ceil(item.size / 1000)} KB`,fileLink(item.id)\n  ]),'No files have been uploaded.');\n}\n\nfunction appointmentTable(rows, office = false) {\n  return table(['Reference',...(office ? ['Requester'] : []),'Preferred date','Purpose','Status','Office response',...(office ? ['Actions'] : [])],\n    rows.map((x) => [escape(x.reference),...(office ? [escape(x.name)] : []),humanDate(x.requested_date),escape(x.purpose),badge(x.status),escape(x.note || '—'),...(office ? [reviewButton('appointment-review',x.id,'Review')] : [])]),\n    'No appointments have been requested.');\n}\nfunction officeBody(sub, data) {\n  const {stats = {}, activity = [], applications = [], grievances = [], documents = [], appointments = [], members = [], content = [], payments = [], enquiries = [], staff_accounts = [], audit = []} = data;\n  if (!sub) return statGrid(Object.entries(stats).map(([name,value]) => [titleCase(name.replaceAll('_',' ')),typeof value === 'number' && name === 'payments_collected' ? money(value) : value])) +\n    `<div class=\"stack\"><h3>Recent office activity</h3>${table(['When','Activity','Record'],activity.map((x) => [humanDate(x.created_at),escape(x.action),escape(x.target || '—')]),'No recent office activity.')}</div>`;\n  if (sub === 'uploads') return `<div class=\"stack\">${adminFilter('Filter by advocate or file name')}${memberFileTable(data.advocate_uploads,true)}</div>`;\n  if (sub === 'applications') return adminFilter('Filter applications by reference, name, type or status') + table(['Reference','Advocate','Application type','Status','Updated','Actions'],appRows(applications));\n  if (sub === 'members') return `<div class=\"stack\"><div class=\"actions\">${state.user.role === 'superadmin' ? action('Register a Member','admin/accounts') + buttonOpen('Import member records','members-import','outline') : ''}</div>\n    ${adminFilter('Filter members by name, number or status')}${table(['Name','Enrollment','Membership No.','Status','Directory','Actions'],members.map((x) => [\n    escape(x.name),escape(x.enrollment || '—'),escape(x.number || '—'),badge(x.status || 'registered'),x.is_public ? 'Published' : 'Private',reviewButton('member-review',x.id,'Edit')\n    ]))}</div>`;\n  if (['notices','content','meetings'].includes(sub)) {\n    const type = sub === 'notices' ? 'notice' : sub === 'meetings' ? 'meeting' : '';\n    const rows = content.filter((x) => type ? x.type === type : !['notice','meeting'].includes(x.type));\n    return `<div class=\"stack\"><div class=\"actions\">${buttonOpen(type ? `Create ${contentTypes[type].toLowerCase()}` : 'Add content','content-new-' + (type || 'download'))}\n    ${sub === 'notices' ? buttonOpen('Import notices','notices-import','outline') : ''}${sub === 'content' ? buttonOpen('View enquiries','enquiries','outline') : ''}</div>\n    ${adminFilter('Filter titles, categories or status')}\n    ${table(['Title','Type','Category','Status','Updated','Actions'],rows.map((x) => [escape(x.title),escape(contentTypes[x.type]),escape(x.category || '—'),badge(versionLabel(x)),humanDate(x.updated_at),\n      reviewButton('content-edit',x.id,'Edit')]))}</div>`;\n  }\n  if (sub === 'grievances') return adminFilter('Filter grievances by reference, category or status') + table(['Reference','Category','Status','Updated','Actions'],grievanceRows(grievances));\n  if (sub === 'appointments') return appointmentTable(appointments,true);\n  if (sub === 'documents') return `<div class=\"stack\">\n    <section class=\"stack\"><h3>Private Member Credentials</h3><div>${buttonOpen('Upload credential','credential-upload')}</div>\n      ${memberFileTable(data.member_credentials,true)}</section>\n    <section class=\"stack\"><h3>Issued Documents</h3><div>${buttonOpen('Issue document','document-new','outline')}</div>\n      ${documentTable(documents,true)}</section></div>`;\n  if (sub === 'payments') return `<div class=\"stack\">${data.payment_enabled ? '' : '<p class=\"callout\">Gateway credentials are pending. Payments and refunds are disabled.</p>'}\n  ${table(['Reference','Purpose','Amount','Status','Date','Actions'],payments.map((x) => [\n    escape(x.reference),escape(x.kind),money(x.amount),badge(x.status),humanDate(x.created_at),\n    data.payment_enabled && x.status === 'confirmed' ? reviewButton('refund',x.id,'Request refund') : '—'\n  ]))}</div>`;\n  if (sub === 'reports') return `<div class=\"cards\">${['members','applications','renewals','payments','grievances','notices','activity'].map((x) => `<article class=\"card\"><span class=\"service-icon\">${icon('report')}</span>\n    <h3>${titleCase(x)} report</h3><div class=\"actions\">${reviewButton('report',x,'Choose dates & export')}</div></article>`).join('')}</div>`;\n  if (sub === 'settings') return `<div class=\"stack\">\n    <section class=\"card\"><h3>Institutional details</h3>${form('settings',Object.entries(settingsFields).map(([key,label]) =>\n      field(label,key,{value:setting(key),required:key === 'name',type:key.endsWith('_url') ? 'url' : key === 'email' ? 'email' : key === 'welcome_body' || key.startsWith('notification_') ? 'textarea' : 'text',attrs:'maxlength=\"1000\"'})).join(''),'Save settings')}</section>\n    <section class=\"card stack\"><h3>Office accounts</h3><div class=\"actions\">${buttonOpen('Add office account','staff-new')}${buttonOpen('Configure permissions','roles','outline')}</div>\n    ${table(['Name','Email','Role','Status','Actions'],staff_accounts.map((x) => [escape(x.name),escape(x.email),escape(roleName[x.role]),badge(x.enabled ? 'active' : 'suspended'),\n    x.id !== state.user.id ? reviewButton('staff-status',x.id,x.enabled ? 'Deactivate' : 'Activate') : 'Current account']))}</section></div>`;\n  if (sub === 'audit') return adminFilter('Filter audit events') + table(['Time','Actor','Action','Target'],audit.map((x) =>\n    [escape(new Intl.DateTimeFormat('en-IN',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(x.created_at))),escape(x.actor_name || 'System'),escape(x.action),escape(x.target)]));\n  return empty('This section is unavailable.');\n}\nfunction adminFilter(placeholder) {\n  return `<label class=\"filter-bar\">Search records<input data-table-filter type=\"search\" placeholder=\"${escape(placeholder)}\"></label>`;\n}\n\nconst hidden = (name,value) => `<input type=\"hidden\" name=\"${name}\" value=\"${escape(value)}\">`;\nconst previewNote = () => state.public.preview ? '<p class=\"callout warm\">Use sample information and files for this preview.</p>' : '';\nconst refCards = (rows) => rows?.map((x) => fileLink(x.id,x.name || 'Download attachment')).join('') || '';\nconst personnel = () => [['','Unassigned'],...(state.dashboard?.assignees || []).map((x) => [x.id,x.name])];\nconst usersList = () => [['','Choose an advocate'],...(state.dashboard?.members || []).map((x) => [x.id,x.name])];\nconst qrKinds = ['Membership certificate','Renewal certificate','No-dues certificate','Identity card','Official letter'];\nconst permissionTitles = {applications:'Review applications',members:'Manage members',content:'Manage content',publish:'Publish content',\n  grievances:'Review grievances',appointments:'Manage appointments',documents:'Issue documents',payments:'Manage payments',reports:'Export reports',settings:'Edit settings',audit:'View audit logs'};\n\nfunction contentForm(item = {}, type = 'download') {\n  const statuses = permissions('publish') ? ['draft','in review','published','scheduled','unpublished','archived'] : ['draft','in review'];\n  const canPublish = permissions('publish');\n  return form('content-save', (item.id ? hidden('id',item.id) : '') +\n    field('Content type','type',{value:item.type || type,list:Object.entries(contentTypes)}) + field('Status','status',{value:item.status || 'draft',list:statuses.map((x) => [x,titleCase(x)])}) +\n    field('Title','title',{value:item.title,full:true,attrs:'maxlength=\"180\"'}) + field('Category','category',{value:item.category,required:false}) +\n    field('Subtitle, term or venue','subtitle',{value:item.subtitle,required:false}) + field('Event or notice date','event_date',{type:'date',value:item.event_date,required:false}) +\n    (canPublish ? field('Scheduled publication date and time (IST)','published_at',{type:'datetime-local',value:item.published_at ? new Date(new Date(item.published_at).getTime() + 19800000).toISOString().slice(0,16) : '',required:false}) : '') +\n    field('Approved link or photo URL (HTTPS)','url',{type:'url',value:item.url,required:false,full:true}) +\n    field('Description, agenda or text','body',{type:'textarea',full:true,value:item.body,required:false}) +\n    (item.type === 'meeting' || type === 'meeting' ? field('Attendance record (office only)','attendance',{type:'textarea',value:item.attendance,required:false,full:true}) : '') +\n    fileControl('Document, image or approved minutes') + (item.file_id ? `<div class=\"full\">${fileLink(item.file_id,'Existing attachment')}</div>` : ''),'Save content');\n}\nfunction recordDetails(item) {\n  return `<div class=\"stack\"><p><strong class=\"verified\">${escape(item.reference)}</strong> ${badge(item.status)}</p>\n    ${item.name ? `<p>Submitted by ${escape(item.name)}</p>` : ''}\n    ${item.data ? table(['Field','Value'],objectRows(item.data)) : plain(item.description)}\n    ${item.files?.length ? `<div class=\"actions\">${refCards(item.files)}</div>` : ''}${timeline(item.history)}</div>`;\n}\n\nasync function showAction(key, id) {\n  if (key === 'account-password') {\n    openDialog('Set Temporary Password',form('account-password',hidden('id',id) + passwordField(),'Set password'));\n    return;\n  }\n  const data = state.dashboard || {};\n  if (key === 'application-review') {\n    const item = await api('applications/' + encodeURIComponent(id));\n    const editable = ['Submitted','Under review','Correction requested'].includes(item.status);\n    return openDialog(item.kind, recordDetails(item) + (editable ? `<div class=\"section\"><h3>Office decision</h3>${form('application-review',hidden('id',id) +\n      field('Update status','status',{value:'Under review',list:applicationStatuses}) + field('Assign to','assignee',{value:item.assignee,list:personnel(),required:false}) +\n      field('Enrollment verification','verification',{value:item.verification || '',list:[['','Pending'],['Verified','Verified'],['Unable to verify','Unable to verify']],required:false}) +\n      field('Decision note (required for rejection or corrections)','message',{type:'textarea',full:true,required:false}) +\n      (item.kind === 'New membership' ? checkbox('Approve listing in the public advocate directory','is_public') : '') +\n      (item.kind === 'New membership' || item.kind === 'Membership renewal' ? field('Membership expiry date','expiry',{type:'date',required:false}) : ''),\n      'Save decision')}</div>` : '') +\n      `<p><a class=\"text-link\" href=\"/api/applications/${encodeURIComponent(id)}/acknowledgement.pdf\" download>Acknowledgement PDF</a></p>`);\n  }\n  if (key === 'grievance-review') {\n    const item = await api('grievances/' + encodeURIComponent(id));\n    return openDialog(item.category + ' grievance',recordDetails(item) + `<div class=\"section\">${form(key,hidden('id',id) +\n      field('Status','status',{value:item.status,list:grievanceStatuses}) +\n      field('Assign to','assignee',{value:item.assignee,list:personnel(),required:false}) +\n      field('Message to applicant or resolution','message',{type:'textarea',required:false,full:true}) +\n      field('Office-only remarks','internal',{type:'textarea',required:false,full:true}),'Save update')}</div>`);\n  }\n  if (key === 'appointment-review') {\n    const item = data.appointments?.find((x) => x.id === id);\n    if (!item) return;\n    return openDialog('Review Appointment',form(key,\n      hidden('id',id) + field('Status','status',{value:item.status,list:['Requested','Confirmed','Declined','Completed']}) +\n      field('Office response','note',{type:'textarea',value:item.note,full:true,required:false}),'Save decision'));\n  }\n  if (key.startsWith('content-new-')) return openDialog('Create ' + contentTypes[key.slice(12)],contentForm({},key.slice(12)));\n  if (key === 'content-edit') {\n    const item = data.content.find((x) => x.id === id);\n    const versions = await api('admin/content/' + encodeURIComponent(id) + '/history');\n    return openDialog('Edit ' + contentTypes[item.type],contentForm(item) + '<div class=\"section\"><h3>Publication and version history</h3>' +\n      table(['Version','Title','Status','Saved'],versions.rows.map((v) => [escape(v.version),escape(v.title),badge(v.status),humanDate(v.created_at)])) + '</div>');\n  }\n  if (key === 'notices-import' || key === 'members-import') {\n    const notices = key === 'notices-import';\n    return openDialog(notices ? 'Import Notice Drafts' : 'Import Member Records', `<p class=\"meta\">Upload UTF-8 CSV with the header <code>${notices ? 'title,category,body,event_date' : 'name,email,enrollment,category'}</code>.</p>` +\n      form(key,field('CSV file','file',{type:'file',full:true,attrs:'accept=\".csv,text/csv\"'}),'Import records'));\n  }\n  if (key === 'member-review') {\n    const item = data.members?.find((x) => x.id === id);\n    if (!item) return;\n    return openDialog('Edit Member',form('member-save',hidden('id',id) +\n      field('Full name','name',{value:item.name}) +\n      field('Enrollment number','enrollment',{value:item?.enrollment,required:false}) + field('Directory category','category',{value:item?.category || 'General'}) +\n      field('Membership status','status',{value:item?.status || 'active',list:['active','suspended','inactive','registered']}) +\n      field('Renewal date','expiry',{type:'date',value:item?.expiry,required:false}) +\n      checkbox('Show authorized name and reference numbers in the public directory','is_public',Boolean(item?.is_public)),\n      'Save member'));\n  }\n  if (key === 'enquiries') return openDialog('Office Enquiries',\n    table(['Received','Name','Email','Subject','Message'],data.enquiries.map((x) => [humanDate(x.created_at),escape(x.name),escape(x.email),escape(x.subject),escape(x.message)])));\n  if (key === 'credential-upload') return openDialog('Upload a Member Credential',previewNote() +\n    '<p>Uploaded credentials are available to authorized office staff.</p>' +\n    form(key,field('Advocate','user_id',{list:usersList(),full:true}) + fileControl('Credential document',true),'Save private credential'));\n  if (key === 'document-new') return openDialog('Issue a Document',previewNote() + form(key,field('Advocate','user_id',{list:usersList(),full:true}) +\n    field('Document type','kind',{list:qrKinds,full:true}) + field('Document details','note',{type:'textarea',full:true,required:false}) +\n    checkbox('I confirm that the office authorizes this issue.','consent',false,'required'),'Issue document'));\n  if (key === 'revoke') return openDialog('Revoke Document',form(key,hidden('id',id) + field('Reason','reason',{type:'textarea',full:true}),'Revoke document'));\n  if (key === 'refund') return openDialog('Request Refund',form(key,hidden('id',id) + field('Reason','reason',{type:'textarea',full:true}),'Request full refund'));\n  if (key === 'report') return openDialog(titleCase(id) + ' Report',form('report',hidden('report',id) +\n    field('From date','from',{type:'date',required:false}) + field('To date','to',{type:'date',required:false}) +\n    field('Format','format',{value:'xlsx',list:[['xlsx','Excel (.xlsx)'],['csv','CSV'],['pdf','PDF']]}),'Download report'));\n  if (key === 'staff-new') {\n    return openDialog('Add Office Account',form(key,field('Full name','name') + field('Email address','email',{type:'email'}) +\n      field('Temporary password','password',{type:'password',attrs:'minlength=\"12\" autocomplete=\"new-password\"'}) +\n      field('Role','role',{list:Object.entries(roleName).filter(([role]) => role !== 'advocate')}) +\n      '<p class=\"meta full\">Share the password and the generated authenticator key through institution-approved channels.</p>','Create account'));\n  }\n  if (key === 'staff-status') {\n    const item = data.staff_accounts?.find((x) => x.id === id);\n    return openDialog(item.enabled ? 'Deactivate Office Account' : 'Activate Office Account',`<p>${escape(item.name)}</p>` +\n      form(key,hidden('id',id) + hidden('enabled',item.enabled ? 'false' : 'true'),item.enabled ? 'Deactivate account' : 'Activate account'));\n  }\n  if (key === 'roles') return openDialog('Configure Office Permissions',form(key,['president','secretary','staff'].map((role) =>\n    `<fieldset class=\"full\"><legend>${escape(roleName[role])}</legend><div class=\"grid-two\">${Object.entries(permissionTitles).map(([id,label]) =>\n      checkbox(label,`${role}:${id}`,data.roles?.[role]?.includes(id))).join('')}</div></fieldset>`).join(''),'Save permissions'));\n}\n\nfunction searchDialog(query = '') {\n  const words = query.toLowerCase().trim().split(/\\s+/).filter(Boolean);\n  const advocate = state.user?.role === 'advocate';\n  const pages = advocate ? {notices:publicPages.notices,'portal/files':'My Uploads'} : publicPages;\n  const categories = Object.entries(pages).map(([id,title]) => ({label:title,desc:'Website page',path:id}));\n  const searchable = [['notice','notices']];\n  if (!advocate) searchable.push(['download','downloads'],['event','events'],['faq','faq']);\n  for (const [type,path] of searchable) for (const item of entries(type)) {\n    categories.push({label:item.title,desc:titleCase(type),path: type === 'notice' ? `${path}/${item.id}` : path,body:item.body});\n  }\n  const results = categories.filter((x) => words.every((word) => `${x.label} ${x.body || ''}`.toLowerCase().includes(word))).slice(0,12);\n  const rows = results.length ? `<div class=\"stack\">${results.map((x) => `<div>${link(x.label,x.path)} <span class=\"meta\">· ${escape(x.desc)}</span></div>`).join('')}</div>` : empty('No matching pages or records.');\n  openDialog('Search Website',`<form class=\"filter-bar\" data-search-form>${field('Search pages and notices','q',{value:query,required:false,type:'search'})}<button type=\"submit\" class=\"button primary\">Search</button></form>${rows}`);\n  if (!query) $('input',dialog).focus();\n}\n\nconst simpleForms = {\n  'account-new':'admin/accounts','member-password':'auth/password','chat-send':'chat','payment-link':'admin/payment-link',\n  login:'auth/login','office-login':'auth/login',recovery:'auth/recovery',reset:'auth/reset',enquiry:'enquiries',\n  'advocate-upload':'uploads','credential-upload':'admin/documents/credentials','settings':'admin/settings',\n  'content-save':'admin/content','member-save':'admin/members','members-import':'admin/members/import','notices-import':'admin/content/import',\n  'document-new':'admin/documents','staff-new':'admin/staff','roles':'admin/roles'\n};\nconst recordForms = {\n  'account-status':['admin/accounts','status'],'account-password':['admin/accounts','password'],\n  'application-review':['admin/applications','review'],\n  'grievance-review':['admin/grievances','review'],\n  'appointment-review':['admin/appointments','review'],revoke:['admin/documents','revoke'],\n  refund:['admin/payments','refund'],'staff-status':['admin/staff','status']\n};\nasync function submitPortal(event) {\n  const element = event.target;\n  const key = element.dataset.form;\n  const original = new FormData(element);\n  const attach = original.get('file');\n  const data = attach?.size ? original : Object.fromEntries([...original].filter(([,value]) => !(value instanceof File)));\n  const submit = $('button[type=submit]',element);\n  const error = $('[data-error]',element);\n  error.textContent = '';\n  submit.disabled = true;\n  try {\n    if (key === 'report') {\n      const {report,format,from,to} = data;\n      const response = await fetch(`/api/admin/reports/${report}.${format}?${params({from,to})}`,{credentials:'same-origin'});\n      if (!response.ok) throw new Error((await response.json()).error || 'Could not export report.');\n      const object = URL.createObjectURL(await response.blob());\n      const anchor = document.createElement('a');\n      anchor.href = object;\n      anchor.download = `${report}.${format}`;\n      anchor.click();\n      setTimeout(() => URL.revokeObjectURL(object), 1000);\n      dialog.close();\n      return;\n    }\n    if (key === 'verify' || key === 'track') {\n      const lookup = await api(key,{method:'POST',data});\n      $('#lookup-result').innerHTML = `<div class=\"callout ${lookup.status === 'valid' ? 'good' : ''}\"><strong>${escape(lookup.kind)}</strong>\n        <p>${escape(lookup.reference || lookup.number)} · ${escape(titleCase(lookup.status))}</p>\n        <span>${lookup.date ? 'Date ' + humanDate(lookup.date) : ''}</span>${lookup.preview ? '<p>Sample record from the preview environment.</p>' : ''}</div>`;\n      return;\n    }\n    const [prefix, suffix] = recordForms[key] || [];\n    const endpoint = key === 'admin-chat-send' ? 'admin/chat/' + encodeURIComponent(data.id) : simpleForms[key] || prefix + '/' + encodeURIComponent(data instanceof FormData ? data.get('id') : data.id) + '/' + suffix;\n    if (key === 'office-login') data.office = true;\n    const result = await api(endpoint,{method:'POST', data});\n    if (['login','office-login'].includes(key)) {\n      state.user = result.user;\n      state.public = await api('public');\n      navigate(staff() ? 'admin' : 'portal');\n      return;\n    }\n    if (key === 'recovery') {\n      element.reset();\n      if (result.preview_token) openDialog('Password Reset Preview',`<p>${escape(result.message)}</p>${action('Use sample reset link','reset?' + params({token:result.preview_token}))}`);\n      else toast(result.message);\n      return;\n    }\n    if (key === 'reset') {\n      navigate('login');\n      toast('Password updated.');\n      return;\n    }\n    if (key === 'enquiry') { element.reset(); toast('Your enquiry was recorded.'); return; }\n    if (key === 'account-new') {\n      history.replaceState(null,'',route('admin/accounts'));\n      await render(false);\n      openDialog('Member Account Created',`<p>Share the user ID and temporary password privately with the member.</p>\n        <p>User ID <code>${escape(result.id)}</code></p><p>Registered email ${escape(result.email)}</p>`);\n      return;\n    }\n    if (key === 'chat-send' || key === 'admin-chat-send') {\n      navigate(key === 'chat-send' ? 'portal/chat' : 'admin/chat?' + params({member:data.id}));\n      return;\n    }\n    if (key === 'staff-new') {\n      dialog.close();\n      await render(false);\n      openDialog('Office Account Created',`<p>Authenticator setup key</p><p class=\"callout verified\">${escape(result.authenticator_key)}</p>`);\n      return;\n    }\n    if (dialog.open) dialog.close();\n    if (['settings','content-save','notices-import'].includes(key)) state.public = await api('public');\n    toast(result.message || 'Changes saved.');\n    await render(false);\n  } catch (problem) {\n    error.textContent = problem.message;\n    if (key === 'verify' || key === 'track') $('#lookup-result').textContent = '';\n  } finally {\n    submit.disabled = false;\n  }\n}\n\nasync function render(scroll = true) {\n  const stamp = ++state.routeVersion;\n  const [path = '', queryString = ''] = location.hash.slice(2).split('?');\n  const [page = '', sub = ''] = path.split('/');\n  if (state.user?.role === 'advocate' && !(page === 'notices' || (page === 'portal' && portalPages.some(([id]) => id === sub)))) {\n    return navigate('portal');\n  }\n  const query = Object.fromEntries(new URLSearchParams(queryString));\n  if (scroll) {\n    if (dialog.open) dialog.close();\n    window.scrollTo(0,0);\n  }\n  renderChrome(page,sub);\n  document.title = page ? `${publicPages[page] || (page === 'admin' ? 'Office Dashboard' : page === 'portal' ? 'Advocate Portal' : titleCase(page.replaceAll('-',' ')))} | ${institutionName()}` : `${institutionName()} | Member Services`;\n  try {\n    if (['register','login','office-login','recover','reset'].includes(page)) authView(page);\n    else if (page === 'portal' || page === 'admin') await dashboardView(page === 'admin',sub,query);\n    else await publicView(page,sub,query);\n    if (scroll && stamp === state.routeVersion && page) main.focus({preventScroll:true});\n  } catch (problem) {\n    if (stamp === state.routeVersion) pageShell('Unable to load this page','',empty(problem.message) + link('Return home',''));\n  }\n}\ndocument.addEventListener('click', async (event) => {\n  const button = event.target.closest('button');\n  if (!button) return;\n  const { dataset } = button;\n  try {\n    if ('close' in dataset) dialog.close();\n    if ('menu' in dataset) button.setAttribute('aria-expanded',$('#primary-nav').classList.toggle('open'));\n    if ('search' in dataset) searchDialog();\n    if ('font' in dataset) {\n      const big = document.documentElement.style.fontSize === '112%';\n      document.documentElement.style.fontSize = big ? '' : '112%';\n      button.setAttribute('aria-pressed',!big);\n    }\n    if ('contrast' in dataset) {\n      const high = document.documentElement.dataset.contrast === 'high';\n      document.documentElement.dataset.contrast = high ? '' : 'high';\n      button.setAttribute('aria-pressed',!high);\n    }\n    if ('print' in dataset) window.print();\n    if ('logout' in dataset) {\n      await api('auth/logout',{method:'POST',data:{}});\n      state.user = null;\n      state.dashboard = null;\n      state.public = await api('public');\n      navigate('');\n    }\n    if ('open' in dataset) await showAction(dataset.open,dataset.id);\n  } catch (problem) {\n    button.disabled = false;\n    toast(problem.message);\n  }\n});\ndocument.addEventListener('input',(event) => {\n  if (!event.target.matches('[data-table-filter]')) return;\n  const query = event.target.value.toLowerCase();\n  for (const tr of main.querySelectorAll('tbody tr')) tr.hidden = !tr.textContent.toLowerCase().includes(query);\n});\ndocument.addEventListener('submit',(event) => {\n  const { dataset } = event.target;\n  if ('searchForm' in dataset) {\n    event.preventDefault();\n    searchDialog(new FormData(event.target).get('q'));\n  }\n  if (dataset.publicFilter) {\n    event.preventDefault();\n    navigate(dataset.publicFilter + '?' + params(Object.fromEntries(new FormData(event.target))));\n  }\n  if (dataset.form) {\n    event.preventDefault();\n    void submitPortal(event);\n  }\n});\nwindow.addEventListener('hashchange',() => { if (state.public) void render(); });\nPromise.all([api('public'),api('session')]).then(([publicData,session]) => {\n  state.public = publicData;\n  state.user = session.user;\n  return render();\n}).catch((problem) => {\n  renderChrome();\n  main.innerHTML = `<div class=\"wrap loading\"><h1>Service temporarily unavailable</h1><p>${escape(problem.message)}</p></div>`;\n});\n"}],
["/assets/patna-high-court.jpg", {type:"image/jpeg", body:Uint8Array.from(atob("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"), (c) => c.charCodeAt(0))}]]));
